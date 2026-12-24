/**
 * A server from the MCP registry, by its name: its entry says where it is
 * and what it's for, so it becomes a plugin with one integration, and there's
 * nothing to download.
 */
import type { Context } from "pairz";
import { headerProblem } from "pairz/features/mcpClient/contract";
import type { Address } from "./address.ts";
import { getter, type Got, jsonOf, refused, settingsOf } from "./get.ts";
import { hides, plainWords } from "./hidden.ts";
import type { Left } from "./left.ts";
import { headerOf, integrationName, integrationOf } from "./servers.ts";
import type { Source } from "./source.ts";
import type { Turned } from "./turned.ts";

export const REGISTRY = "https://registry.modelcontextprotocol.io";
const OFFICIAL = "io.modelcontextprotocol.registry/official";
const HEADERS = { accept: "application/json", "user-agent": "pairz" };
/** The longest one entry may be, in bytes. */
const ENTRY = 500_000;

type Header = { name?: unknown; value?: unknown; isRequired?: unknown; isSecret?: unknown };
export type Remote = { type?: unknown; url?: unknown; headers?: unknown };

/** A server as the registry lists it: only what's read of it. */
export type Listing = {
  server: {
    name: string;
    title?: unknown;
    description?: unknown;
    version: string;
    remotes?: Remote[];
    packages?: unknown[];
  };
  _meta?: Record<string, { status?: string; isLatest?: boolean; updatedAt?: string } | undefined>;
};

export const metaOf = (listing: Listing) => listing._meta?.[OFFICIAL] ?? {};

/** Throws where the registry has no answer. */
const answered = ({ status }: Got) => {
  if (status === 200) return;
  throw status === 429
    ? refused("busy", "The MCP registry is being asked too much right now. Try again in a while.")
    : refused("unreachable", "The MCP registry didn't answer.");
};

/** An entry as the registry has it now; `latest`, unless a version is said. */
export async function listingOf(ctx: Context, name: string, version = "latest"): Promise<Listing> {
  const { origin, host } = new URL(settingsOf(ctx)?.registry ?? REGISTRY);
  const address = `${origin}/v0.1/servers/${encodeURIComponent(name)}/versions/${
    encodeURIComponent(version)
  }`;
  const get = getter(ctx, [host]);
  const ask = (url: string) => get(url, { max: ENTRY, headers: HEADERS });
  // One taken down is only told of when it's asked for so.
  const first = await ask(address);
  const got = first.status === 404 ? await ask(`${address}?include_deleted=true`) : first;
  if (got.status === 404) {
    throw refused("not_found", `The MCP registry has no server called ${name}.`);
  }
  answered(got);
  const listing = jsonOf(got, host) as Listing;
  const { name: its, version: at } = listing?.server ?? {};
  if (its !== name || typeof at !== "string" || at.length > 255 || hides(at)) {
    throw refused("unreachable", "The MCP registry answered something else than expected.");
  }
  return listing;
}

/** The headers whoever connects a server has to fill in. */
const asked = ({ headers }: Remote): Header[] =>
  (Array.isArray(headers) ? headers as Header[] : []).filter((one) => one?.isRequired === true);

type Registry = Extract<Source, { from: "registry" }>;

/** An entry turned into a plugin with one integration, and its source; refused when it has no web address. */
export async function fromListing(listing: Listing): Promise<{ made: Turned; source: Registry }> {
  const { server } = listing;
  const [space, last] = server.name.split("/");
  // `com.example/mcp` is called by who it's from.
  const name = /^(mcp|server|mcp-server|remote)$/i.test(last) ? space.split(".").at(-1)! : last;
  const left: Left[] = [];
  const remotes = Array.isArray(server.remotes) ? server.remotes : [];
  let integration;
  for (const remote of remotes) {
    const type = remote.type === "streamable-http" ? "http" : remote.type;
    const needs = asked(remote);
    const [need] = needs;
    const header = need && headerOf(String(need.name), need.value);
    const made = needs.length > 1 || (header && headerProblem(header))
      ? {
        what: String(remote.url),
        why: "setting" as const,
        detail: needs.map((one) => plainWords(one.name, 80)).join(", "),
      }
      : await integrationOf(name, { type, url: remote.url });
    if ("why" in made) left.push({ ...made, what: plainWords(remote.url, 300) || made.what });
    else if (!integration) {
      integration = {
        ...made,
        name: integrationName(name),
        ...(header ? { header } : {}),
      };
    }
  }
  if (Array.isArray(server.packages) && server.packages.length) {
    left.push({ what: name, why: "local" });
  }
  if (!integration) {
    throw refused(
      "invalid",
      `${server.name} has no web address it can be reached at from here: it can't be brought.`,
    );
  }
  const description = plainWords(server.description, 500);
  const made: Turned = {
    files: {},
    manifest: {
      name: integrationName(name),
      version: server.version,
      title: plainWords(server.title, 80) || plainWords(name, 80),
      ...(description ? { description } : {}),
      maker: plainWords(server.name.split("/")[0], 80),
      skills: [],
      agents: [],
      integrations: [integration],
    },
    left,
    scripts: [],
  };
  return { made, source: { from: "registry", name: server.name, version: server.version } };
}

/** A server's entry and what it's made, at a version or the latest; one that was taken down is refused. */
export async function fromRegistry(
  ctx: Context,
  { name, version }: Extract<Address, { from: "registry" }>,
): Promise<{ made: Turned; source: Registry }> {
  const listing = await listingOf(ctx, name, version);
  if (metaOf(listing).status === "deleted") {
    throw refused("gone", `${name} was taken out of the MCP registry.`);
  }
  return await fromListing(listing);
}

/** A server as a search shows it. */
export type Found = {
  name: string;
  title?: string;
  description?: string;
  version: string;
  url: string;
};

type Directory = {
  mcpServers?(words: string): Promise<Found[]>;
  mcpGone?(names: string[]): Promise<string[]>;
};
export const directoryOf = ({ resources }: Pick<Context, "resources">): Directory =>
  (resources.directory ?? {}) as Directory;

/** The largest a search's answer may be, in bytes. */
const ANSWER = 2_000_000;

/**
 * Servers with these words: from the directory's copy of the list, where the
 * app keeps one, else as the registry finds them itself, by name.
 */
export async function find(ctx: Context, words: string): Promise<Found[]> {
  const { mcpServers } = directoryOf(ctx);
  if (mcpServers) return await mcpServers(words);
  const { origin, host } = new URL(settingsOf(ctx)?.registry ?? REGISTRY);
  const query = new URLSearchParams({ search: words, version: "latest", limit: "50" });
  const got = await getter(ctx, [host])(`${origin}/v0.1/servers?${query}`, {
    max: ANSWER,
    headers: HEADERS,
  });
  answered(got);
  const said = jsonOf(got, host) as { servers?: Listing[] } | null;
  if (!Array.isArray(said?.servers)) {
    throw refused("unreachable", "The MCP registry didn't answer.");
  }
  return said.servers.flatMap((listing) => {
    const { name, title, description, version, remotes = [] } = listing.server ?? {};
    const url = remotes.find((one) => one.type === "streamable-http")?.url;
    if (typeof url !== "string" || !url.startsWith("https:") || typeof name !== "string") return [];
    if (metaOf(listing).status === "deleted") return [];
    const [shown, about] = [plainWords(title, 80), plainWords(description, 300)];
    return [{
      name: plainWords(name, 300),
      ...(shown ? { title: shown } : {}),
      ...(about ? { description: about } : {}),
      version: plainWords(version, 100),
      url: plainWords(url, 2_000),
    }];
  }).slice(0, 30);
}
