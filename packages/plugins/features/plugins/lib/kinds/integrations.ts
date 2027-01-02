/**
 * Integrations (`mcp.add`): outside MCP servers, for the spaces the install is
 * for, under the org's policy, so one may wait for its yes. One that all of
 * them have already, by its address, is used as it is; but not by a plugin from
 * outside, which gets one of its own: its agents may use the tools approved
 * for it, not all that the other one lets.
 */
import type { Context } from "pairz";
import { ORG, placeOf, type Seen, shared } from "pairz/features/spaces/contract";
import type { IntegrationSaid } from "../manifest.ts";
import { allHave } from "../record.ts";
import { only, type Part, type PartKind, type Place } from "./kind.ts";

type Server = {
  server: string;
  name: string;
  url: string;
  in: Seen;
  tools: string[];
  mode?: string;
};
type Its = Part & { said: IntegrationSaid };

/** The longest a server's name may be. */
const LONGEST = 24;

const addressOf = (url: string) => URL.canParse(url) ? new URL(url).toString() : url;

const input = ({ said }: Its, place: Place) => ({ ...said, space: place.in });

const sameAs = ({ url }: Server, { said }: Its) => addressOf(url) === addressOf(said.url);

const serverOf = async (ctx: Context, id: string) =>
  (await ctx.call<Server[]>("mcp.servers", {}))
    .find((one) => one.server === id);

export const integrations: PartKind<Its> = {
  kind: "integrations",
  of: "mcpServer",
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
  async create(ctx, part, place) {
    const all = await ctx.call<Server[]>("mcp.servers", {});
    const same = place.plugin.outside
      ? undefined
      : all.find((one) => sameAs(one, part) && allHave(place.list, one.in));
    if (same) return { id: same.server, found: true };
    let name = part.key;
    const org = (list: Seen) => list.includes(ORG);
    const taken = all.filter((one) =>
      org(one.in) === org(place.list) && shared(one.in, place.list).length
    );
    for (let n = 2; taken.some((one) => one.name === name); n++) {
      name = `${part.key.slice(0, LONGEST - `-${n}`.length)}-${n}`;
    }
    const { server } = await ctx.call<{ server: string }>("mcp.add", {
      ...input(part, place),
      name,
      later: true,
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
    const { name = part.key, in: list = place.list } = await serverOf(ctx, id) ?? {};
    const { mode = "each", header = null } = part.said;
    // Who sees it by now.
    const space = placeOf("mcpServer", { _id: id, in: list });
    await ctx.call("mcp.add", { ...part.said, space, mode, header, name, later: true });
  },
  remove: (ctx, id) => ctx.call("mcp.remove", { server: id }),
};
