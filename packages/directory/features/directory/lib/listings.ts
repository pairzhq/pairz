/**
 * The MCP registry's list, copied into the directory (`mcpListing`), since
 * the registry asks those who use it to keep a copy and promises no uptime:
 * each server's latest version, when it has a web address, and nothing else
 * of it. Once whole, only what changed since is asked for, each hour. A
 * server the registry took down leaves the search, and stays known as gone,
 * for the orgs that have it to be told.
 *
 * What a listing says is somebody else's: it's kept as plain words, short,
 * and whoever brings one reads the registry's own entry then, not this.
 */
import { type Context, failure } from "pairz";
import { allowed, type Resolve } from "pairz/features/webTools/contract";
import type { McpListing } from "../collections/mcpListing.ts";
import type { McpListingSync } from "../collections/mcpListingSync.ts";
import { settingsOf } from "./settings.ts";

/** The `mcpRegistry` setting: which registry to copy, and how. */
export type RegistrySettings = {
  /** Its address, if it isn't the official one. */
  url?: string;
  /** Hosts whose addresses are looked up some other way (tests). */
  resolve?: Resolve;
  /** How long one run reads for, in ms (60 s): the first whole copy takes several. */
  spend?: number;
};

const OFFICIAL = "https://registry.modelcontextprotocol.io";
const META = "io.modelcontextprotocol.registry/official";
const HOUR = 3_600_000;
/** What changed while the last copy was being made is asked for again. */
const OVERLAP = 5 * 60_000;
const PAGE = 100;
/** The largest a page may be, in bytes. */
const LARGEST = 8_000_000;
export const SYNC = "registry";

type Page = { servers: Entry[]; next?: string };
type Entry = {
  server: {
    name: string;
    title?: unknown;
    description?: unknown;
    version?: unknown;
    remotes?: unknown;
  };
  meta: { status?: string; isLatest?: boolean };
};

const lookup: Resolve = async (host) => {
  const { lookup } = await import("node:dns/promises");
  return (await lookup(host, { all: true })).map((one) => one.address);
};

/** A server's name, as the registry lets one be: any other can't be brought, so it isn't kept. */
const NAME = /^[a-zA-Z0-9.-]{1,100}\/[a-zA-Z0-9._-]{1,200}$/;

/** Words on one line, with nothing hidden in them. */
const words = (value: unknown, most: number): string =>
  typeof value === "string"
    ? value.replace(/[\s\u2028\u2029]+/g, " ").replace(/[\p{C}\p{Cs}]/gu, "").trim().slice(0, most)
    : "";

/** The first web address a server has that anyone could reach: https, with no blank to fill in. */
function addressOf({ remotes }: Entry["server"]): string | undefined {
  const all = Array.isArray(remotes) ? remotes as { type?: unknown; url?: unknown }[] : [];
  return all.filter((one) => one?.type === "streamable-http").map((one) => String(one.url))
    .find((url) =>
      /^https:\/\/[^\s{}<>\p{C}]+$/u.test(url) && URL.canParse(url) && url.length <= 2_000
    );
}

async function pageOf(
  ctx: Context,
  { url = OFFICIAL, resolve = lookup }: RegistrySettings,
  { cursor, since }: { cursor?: string; since?: string },
): Promise<Page> {
  const address = new URL("/v0.1/servers", url);
  address.searchParams.set("limit", String(PAGE));
  address.searchParams.set("version", "latest");
  if (cursor) address.searchParams.set("cursor", cursor);
  if (since) {
    address.searchParams.set("updated_since", since);
    address.searchParams.set("include_deleted", "true");
  }
  await allowed(address, resolve);
  const response = await ctx.fetch(address.toString(), {
    headers: { accept: "application/json", "user-agent": "pairz" },
    redirect: "manual",
    signal: AbortSignal.any([AbortSignal.timeout(30_000), ...(ctx.signal ? [ctx.signal] : [])]),
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    throw failure("unreachable", `The registry answered ${response.status}`);
  }
  const parts: string[] = [];
  const decoder = new TextDecoder();
  let size = 0;
  for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    if (size > LARGEST) throw failure("too_large", "The registry's page is too large");
    parts.push(decoder.decode(part, { stream: true }));
  }
  const said = JSON.parse(parts.join("")) as {
    servers?: ({ server?: Entry["server"]; _meta?: Record<string, Entry["meta"]> } | null)[];
    metadata?: { nextCursor?: string };
  } | null;
  if (!Array.isArray(said?.servers)) throw failure("unreachable", "That isn't the registry's list");
  return {
    // One that makes no sense is passed by: it mustn't stop the copy at its page for good.
    servers: said.servers.flatMap((one) =>
      typeof one?.server?.name === "string" && NAME.test(one.server.name)
        ? [{ server: one.server, meta: one._meta?.[META] ?? {} }]
        : []
    ),
    ...(said.metadata?.nextCursor ? { next: said.metadata.nextCursor } : {}),
  };
}

/** A page's servers as they're kept: those to find, and those taken down. */
function kept(servers: Entry[], at: string): McpListing[] {
  const all = new Map<string, McpListing>();
  for (const { server, meta } of servers) {
    if (meta.isLatest === false) continue;
    const url = addressOf(server);
    const gone = meta.status === "deleted";
    if (!url && !gone) {
      // It had an address before, maybe: it isn't one to find now.
      all.set(server.name, { _id: server.name, name: server.name, off: true, at });
      continue;
    }
    const title = words(server.title, 80);
    const description = words(server.description, 300);
    all.set(server.name, {
      _id: server.name,
      name: server.name,
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      version: words(server.version, 100),
      ...(url ? { url } : {}),
      ...(gone ? { gone: at, off: true } : {}),
      find: `${server.name} ${title} ${description}`.toLowerCase(),
      at,
    });
  }
  return [...all.values()];
}

/**
 * Goes on with the copy from where the last run stopped, or, an hour after
 * the last one began, asks for what changed since. Each page is kept with
 * where the next one is, so a run that's cut short loses nothing.
 */
export async function refresh(ctx: Context): Promise<{ kept: number; whole: boolean }> {
  const settings = settingsOf(ctx).mcpRegistry;
  if (!settings) return { kept: 0, whole: false };
  const syncs = ctx.db.collection<McpListingSync>("mcpListingSync");
  let sync = await syncs.findOne({ _id: SYNC });
  const now = Date.now();
  const { cursor, since: unread } = sync ?? {};
  if (sync?.whole && !cursor && !unread && now - Date.parse(sync.began) < HOUR) {
    return { kept: 0, whole: true };
  }
  if (!sync || !cursor) {
    // What changed since the last one that was read to its end: one that wasn't is read again
    // from where it was to start, so nothing taken down meanwhile is missed.
    const since = unread ??
      (sync?.whole ? new Date(Date.parse(sync.began) - OVERLAP).toISOString() : undefined);
    sync = {
      _id: SYNC,
      began: new Date(now).toISOString(),
      whole: sync?.whole ?? false,
      ...(since ? { since } : {}),
    };
  }
  const until = now + (settings.spend ?? 60_000);
  let count = 0;
  do {
    let page: Page;
    try {
      page = await pageOf(ctx, settings, sync);
    } catch (error) {
      // Where it was may not be a place any more: then it's begun again.
      const failed = (sync.failed ?? 0) + 1;
      const { cursor, ...rest } = sync;
      const next = { ...rest, failed, ...(cursor && failed < 5 ? { cursor } : {}) };
      await syncs.replaceOne({ _id: SYNC }, next, { upsert: true });
      console.warn("The MCP registry's list couldn't be read:", (error as Error).message);
      return { kept: count, whole: sync.whole };
    }
    const listings = kept(page.servers, new Date().toISOString());
    const { cursor: _, failed: __, ...rest } = sync;
    const next: McpListingSync = page.next
      ? { ...rest, cursor: page.next }
      : { _id: SYNC, began: sync.began, whole: true };
    await ctx.transaction(async (tx) => {
      const all = tx.db.collection<McpListing>("mcpListing");
      if (listings.length) {
        await all.deleteMany({ _id: { $in: listings.map(({ _id }) => _id) } });
        await all.insertMany(listings);
      }
      await tx.db.collection<McpListingSync>("mcpListingSync")
        .replaceOne({ _id: SYNC }, next, { upsert: true });
    });
    count += listings.length;
    sync = next;
  } while (sync.cursor && Date.now() < until);
  return { kept: count, whole: sync.whole };
}

/** The most a search answers. */
const MOST = 30;

/** Servers whose name, title or description has every word, those by name first. */
export async function search(ctx: Pick<Context, "db">, text: string): Promise<McpListing[]> {
  const typed = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!typed.length) return [];
  const found = await ctx.db.collection<McpListing>("mcpListing").find({
    off: { $exists: false },
    $and: typed.map((word) => ({ find: { $regex: word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&") } })),
  }, { limit: 300 });
  const by = ({ name, title = "" }: McpListing) =>
    typed.every((word) => title.toLowerCase().includes(word))
      ? 0
      : typed.every((word) => name.toLowerCase().includes(word))
      ? 1
      : 2;
  return found.sort((a, b) => by(a) - by(b) || a.name.localeCompare(b.name)).slice(0, MOST);
}
