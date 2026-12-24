/**
 * A server from the MCP registry, by its name: its entry says where it is
 * and what it's for, so it becomes a plugin with one integration, and there's
 * nothing to download.
 */
import type { Context } from "pairz";
import type { Address } from "./address.ts";
import { getter, jsonOf, refused, settingsOf } from "./get.ts";
import { plainWords } from "./hidden.ts";
import type { Left } from "./left.ts";
import { headerFits, headerOf, integrationName, integrationOf } from "./servers.ts";
import type { Source } from "./source.ts";
import type { Turned } from "./turned.ts";

export const REGISTRY = "https://registry.modelcontextprotocol.io";
const OFFICIAL = "io.modelcontextprotocol.registry/official";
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

/** An entry as the registry has it now; `latest`, unless a version is said. */
export async function listingOf(ctx: Context, name: string, version = "latest"): Promise<Listing> {
  const { origin, host } = new URL(settingsOf(ctx)?.registry ?? REGISTRY);
  const got = await getter(ctx, [host])(
    `${origin}/v0.1/servers/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`,
    { max: ENTRY, headers: { accept: "application/json", "user-agent": "pairz" } },
  );
  if (got.status === 404) {
    throw refused("not_found", `The MCP registry has no server called ${name}.`);
  }
  if (got.status !== 200) throw refused("unreachable", "The MCP registry didn't answer.");
  const listing = jsonOf(got, host) as Listing;
  const { name: its, version: at } = listing?.server ?? {};
  if (its !== name || typeof at !== "string") {
    throw refused("unreachable", "The MCP registry answered something else than expected.");
  }
  return listing;
}

/** The headers whoever connects a server has to fill in. */
const asked = ({ headers }: Remote): Header[] =>
  (Array.isArray(headers) ? headers as Header[] : []).filter((one) => one?.isRequired === true);

/** A server's entry turned into a plugin with one integration; refused when it has no web address. */
export async function turnedListing(listing: Listing): Promise<Turned> {
  const { server } = listing;
  const name = server.name.split("/").at(-1)!;
  const left: Left[] = [];
  const remotes = Array.isArray(server.remotes) ? server.remotes : [];
  let integration;
  for (const remote of remotes) {
    const type = remote.type === "streamable-http" ? "http" : remote.type;
    const needs = asked(remote);
    const [need] = needs;
    const header = need && headerOf(String(need.name), need.value);
    const made = needs.length > 1 || (header && !headerFits(header))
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
  return {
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
}

type Registry = Extract<Source, { from: "registry" }>;

/** A server's entry and what it's made, at a version or the latest; one that was taken down is refused. */
export async function fromRegistry(
  ctx: Context,
  { name, version }: Extract<Address, { from: "registry" }>,
): Promise<{ made: Turned; source: Registry }> {
  const listing = await listingOf(ctx, name, version);
  if (metaOf(listing).status === "deleted") {
    throw refused("gone", `${name} was taken out of the MCP registry.`);
  }
  return {
    made: await turnedListing(listing),
    source: { from: "registry", name, version: listing.server.version },
  };
}
