/**
 * Connections' tools, as a chat tool source: asked each turn, from what's
 * stored (never the network). A person's connections are theirs in turns that
 * work for them (an org server's, in every space); a shared one is anyone's
 * in its space (lib/usable.ts). A tool its catalog entry doesn't allow, or
 * its person switched off, isn't offered. The catalog's servers here they
 * haven't connected are one tool, listing them with where to connect each:
 * nothing reaches them until they do. When a call needs a
 * sign-in (or more access), its person is asked to (chat's `question`), and
 * the call runs again once they answer; asked once: run again, it fails as
 * it is. Tools a connection's server listed but it didn't load (past the
 * limit, or unusable) are said (`notes`, where tools are found): none goes
 * missing unsaid. Each tool's group is its server: past a turn's threshold,
 * chat finds and calls them with the app's own (chat's lib/tool-search.ts).
 */
import { personOf } from "../../../runtime/mod.ts";
import type { Context } from "../../../runtime/mod.ts";
import {
  inCode,
  question,
  ranAgain,
  type Tool,
  type ToolContext,
  type ToolSource,
} from "../../chat/contract.ts";
import type { McpTool } from "../contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { usable } from "../lib/usable.ts";
import { connections } from "../lib/session.ts";
import type { Server } from "../collections/mcpServer.ts";
import { offers, open, servers, visible } from "../lib/catalog.ts";
import { ORG } from "../lib/policy.ts";
import { settingsOf } from "../lib/settings.ts";

const toolOf = (doc: Connection, tool: McpTool): Tool => ({
  description: tool.description,
  group: doc.name,
  // A server's tool may be called from run_code's code: one that asks for a sign-in fails there.
  code: true,
  input: tool.input,
  ...(tool.annotations ? { annotations: tool.annotations } : {}),
  run: async (args: Record<string, unknown>, ctx: ToolContext) => {
    const call = () =>
      ctx.call<string>("mcp.use", { connection: doc._id, tool: tool.name, arguments: args });
    try {
      return await call();
    } catch (error) {
      const code = (error as { code?: string }).code;
      const asks = code === "mcp_signin" || code === "mcp_scope";
      if (!asks || !ctx.step || ranAgain(ctx) || personOf(ctx.actor) !== doc.person) throw error;
      if (ctx.code) throw inCode("it needs its person to sign in first");
      const { authorize } = await ctx.call<{ authorize: string }>("mcp.authorize", {
        connection: doc._id,
      });
      await question(ctx, {
        to: doc.person,
        text: `${(error as Error).message}. Sign in here, then answer: ${authorize}`,
      });
      return "Waiting for the person to sign in.";
    }
  },
});

/** The one tool for the catalog's servers a person hasn't connected: it reaches none of them. */
export const UNCONNECTED = "mcp_servers_to_connect";

const unconnected = (entries: Server[], app: string): Tool => ({
  group: "mcp",
  description: "Lists MCP servers this person may connect but hasn't, each with a link where " +
    "they connect it with their own account. Use it when they need one of these servers' tools.",
  input: { type: "object", properties: {} },
  run: () =>
    Promise.resolve(
      entries.map((entry) =>
        `${entry.name} (${new URL(entry.url).host}): connect at ${app}/?mcp_connect=${entry._id}`
      ).join("\n"),
    ),
});

/** What a connection's server listed that wasn't loaded, and why, said where tools are found. */
const noteOf = (doc: Connection) => {
  const { limit, unusable } = doc.notLoaded!;
  const why = [
    limit && `${limit} past the most a connection offers`,
    unusable && `${unusable} unusable (no name, or a schema or name this app can't take)`,
  ].filter(Boolean).join(", ");
  return `The MCP server ${doc.name} listed ${limit + unusable} tools not loaded (${why}): ` +
    "if the person needs one of them, tell them it isn't available here.";
};

/** A person's connections here that their agent may use, theirs first; and the catalog's entries. */
async function usableHere(ctx: Context, agent: string) {
  const mine = personOf(ctx.actor);
  if (!ctx.in || !mine) return undefined;
  const found = [
    ...await connections(ctx).find({ in: ctx.in }),
    ...await connections(ctx).find({ in: ORG, person: mine }),
  ];
  // Their own first, then the space's shared ones, then the org's: a wider one doesn't take their names.
  const rank = (doc: Connection) => doc.in === ORG ? 2 : doc.person === mine ? 0 : 1;
  found.sort((a, b) => rank(a) - rank(b) || (a._id < b._id ? -1 : 1));
  const entries = new Map(
    (await servers(ctx).find({ in: { $in: [ctx.in, ORG] } })).map((e) => [e._id, e]),
  );
  const kept: { doc: Connection; entry: Server | null | undefined }[] = [];
  for (const doc of found) {
    const entry = doc.server ? entries.get(doc.server) ?? null : undefined;
    if (doc.off?.includes(agent) || !await usable(ctx, doc, entry)) continue;
    kept.push({ doc, entry });
  }
  return { kept, entries };
}

const connectionTools: ToolSource = {
  async tools({ agent }, ctx) {
    const here = await usableHere(ctx, agent);
    if (!here) return {};
    const tools: Record<string, Tool> = {};
    const reached = new Set<string>();
    for (const { doc, entry } of here.kept) {
      if (doc.server) reached.add(doc.server);
      if (doc.status === "signing_in") continue;
      for (const tool of doc.tools ?? []) {
        if (offers(entry, doc, tool.name)) tools[tool.as] ??= toolOf(doc, tool);
      }
    }
    const entries = here.entries;
    const left: Server[] = [];
    for (const entry of entries.values()) {
      if (!reached.has(entry._id) && await open(ctx, entry) && await visible(ctx, entry)) {
        left.push(entry);
      }
    }
    const { url: app } = settingsOf(ctx);
    if (left.length && app) tools[UNCONNECTED] = unconnected(left, new URL(app).origin);
    return tools;
  },
  async notes({ agent }, ctx) {
    const here = await usableHere(ctx, agent);
    return (here?.kept ?? [])
      .filter(({ doc }) =>
        doc.status !== "signing_in" && doc.notLoaded &&
        doc.notLoaded.limit + doc.notLoaded.unusable > 0
      )
      .map(({ doc }) => noteOf(doc));
  },
};

export default { mcp: connectionTools };
