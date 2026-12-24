/**
 * Integrations (`mcp.add`): outside MCP servers, installed in the space under
 * the org's policy, so one may wait for its yes. One the space or the org has
 * already, by its address, is used as it is; but not by a plugin from
 * outside, which gets one of its own: its agents may use the tools approved
 * for it, not all that the other one lets.
 */
import type { Context } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { IntegrationSaid } from "../manifest.ts";
import { plain } from "../record.ts";
import { only, type Part, type PartKind, type Place } from "./kind.ts";

type Server = {
  server: string;
  name: string;
  url: string;
  space: string;
  tools: string[];
  mode?: string;
};
type Its = Part & { said: IntegrationSaid };

/** The longest a server's name may be. */
const LONGEST = 24;

const addressOf = (url: string) => URL.canParse(url) ? new URL(url).toString() : url;

const input = ({ said }: Its, { space }: Place) => ({ ...said, space });

/** The servers a space's agents may reach: its own, and the org's. */
const serversIn = async (ctx: Context, space: string) =>
  (await ctx.call<Server[]>("mcp.servers", {}))
    .filter((one) => one.space === space || one.space === ORG);

const sameAs = ({ url }: Server, { said }: Its) => addressOf(url) === addressOf(said.url);

const serverOf = async (ctx: Context, id: string) =>
  (await ctx.call<Server[]>("mcp.servers", {}))
    .find((one) => one.server === id);

export const integrations: PartKind<Its> = {
  kind: "integrations",
  org: true,
  on: (app) => !!app.actions["mcp.add"],
  parts: ({ manifest }) =>
    (manifest.integrations ?? []).map((said, i) => ({
      key: said.name,
      title: said.name,
      at: `plugin.json: integrations[${i}]`,
      said,
    })),
  action: "mcp.add",
  input,
  check({ said }, { plugin }, _app, tell) {
    if (said.mode === "space" && plugin.manifest.where?.includes("org")) {
      tell(".mode", 'one account for everyone is a space\'s: the whole org has "each", or "none"');
    }
    if (!URL.canParse(said.url) || new URL(said.url).protocol !== "https:") {
      tell(".url", "it's an https address");
    }
    // Whoever approves one from outside names its tools, some of them maybe later.
    if (!said.tools.length && !plugin.outside) tell(".tools", "name the tools it needs");
  },
  // Its name may get a number, and one the space had may be called the same: its address tells it.
  as: ({ said }) => addressOf(said.url),
  stray: async (ctx, { space }, { as, there }) =>
    (await serversIn(ctx, space)).find((one) =>
      one.space === space && addressOf(one.url) === as && !there.includes(one.server)
    )?.server,
  there: async (ctx, part, place) =>
    (await serversIn(ctx, place.space)).filter((one) => sameAs(one, part)).map((one) => one.server),
  async create(ctx, part, place) {
    const here = await serversIn(ctx, place.space);
    // One from outside has only what it made itself, before it stopped: with the tools approved for it.
    const its = ({ server, tools }: Server) =>
      !place.there.includes(server) && plain(tools) === plain(part.said.tools);
    const same = here.find((one) => sameAs(one, part) && (!place.plugin.outside || its(one)));
    if (same) {
      const { server: id } = same;
      return { id, ...(place.there.includes(id) ? { found: true as const } : {}) };
    }
    let name = part.key;
    for (let n = 2; here.some((one) => one.space === place.space && one.name === name); n++) {
      name = `${part.key.slice(0, LONGEST - `-${n}`.length)}-${n}`;
    }
    const { server } = await ctx.call<{ server: string }>("mcp.add", {
      ...input(part, place),
      name,
    });
    return { id: server };
  },
  read: async (ctx, id) => only(await serverOf(ctx, id), ["name", "url", "tools", "mode"]),
  // The name it got stays its name.
  would: ({ said }) => ({
    url: addressOf(said.url),
    tools: said.tools,
    mode: said.mode ?? "each",
  }),
  // Installed again by its name, it's changed: where the org says yes to each, it waits again.
  async update(ctx, id, part, place) {
    const { name = part.key } = await serverOf(ctx, id) ?? {};
    const { mode = "each", header = null } = part.said;
    await ctx.call("mcp.add", { ...input(part, place), mode, header, name });
  },
  remove: (ctx, id) => ctx.call("mcp.remove", { server: id }),
};
