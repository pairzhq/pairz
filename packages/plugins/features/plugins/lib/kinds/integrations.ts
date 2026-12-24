/**
 * Integrations (`mcp.add`): outside MCP servers, installed in the space under
 * the org's policy, so one may wait for its yes. One the space or the org has
 * already, by its address, is used as it is.
 */
import type { Context } from "pairz";
import type { IntegrationSaid } from "../manifest.ts";
import type { Part, PartKind, Place } from "./kind.ts";
import { only } from "./kind.ts";

type Server = { server: string; name: string; url: string; space: string; mode?: string };
type Its = Part & { said: IntegrationSaid };

const ORG = "*";
/** The longest a server's name may be. */
const LONGEST = 24;

const addressOf = (url: string) => URL.canParse(url) ? new URL(url).toString() : url;

const input = ({ said }: Its, { space }: Place) => ({ ...said, space });

export const integrations: PartKind<Its> = {
  kind: "integrations",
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
  check({ said }, _place, _app, tell) {
    if (!URL.canParse(said.url) || new URL(said.url).protocol !== "https:") {
      tell(".url", "it's an https address");
    }
  },
  async create(ctx, part, place, tried) {
    const here = (await ctx.call<Server[]>("mcp.servers", {}))
      .filter((one) => one.space === place.space || one.space === ORG);
    const same = here.find((one) => addressOf(one.url) === addressOf(part.said.url));
    // Its own name, there since a stopped attempt, is the plugin's; else it was here before.
    if (same) {
      const own = tried && same.space === place.space && same.name === part.key;
      return { id: same.server, ...(own ? {} : { found: true as const }) };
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
  read: async (ctx: Context, id) =>
    only(
      (await ctx.call<(Server & { tools: string[] })[]>("mcp.servers", {}))
        .find((one) => one.server === id),
      ["name", "url", "tools", "mode"],
    ),
  remove: (ctx, id) => ctx.call("mcp.remove", { server: id }),
};
