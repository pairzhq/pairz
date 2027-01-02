/** Connections' tools and notes for chat, taken from snapshots, not the network. */
import { byEvent, failure, matches, personOf } from "../../../runtime/mod.ts";
import type { Context } from "../../../runtime/mod.ts";
import type { Tool, ToolContext, ToolSource } from "../../chat/contract.ts";
import type { McpNotLoaded, McpTool } from "../contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { appsFor } from "../lib/apps.ts";
import { allowed } from "../lib/ask.ts";
import { appOf, usable, usableServer } from "../lib/usable.ts";
import { connections } from "../lib/session.ts";
import type { Server } from "../collections/mcpServer.ts";
import { modeOf, offers, open, servers, usedAt, visible } from "../lib/catalog.ts";
import { settingsOf } from "../lib/settings.ts";
import {
  listOf,
  nameOf,
  namesFor,
  ORG,
  PERSONAL,
  personalOf,
  usedIn,
} from "../../spaces/contract.ts";

const toolOf = (doc: Connection, tool: McpTool): Tool => ({
  description: tool.description,
  group: doc.name,
  // A server's tool may be called from run_code's code: one that asks for a sign-in fails there.
  code: true,
  input: tool.input,
  ...(tool.annotations ? { annotations: tool.annotations } : {}),
  run: async (args: Record<string, unknown>, ctx: ToolContext) => {
    const may = await allowed(ctx, { id: appOf(doc), name: doc.name }, tool, args);
    if (may !== true) return may;
    try {
      const said = await ctx.call<string>("mcp.use", {
        connection: doc._id,
        tool: tool.name,
        arguments: args,
      });
      return `${await markOf(doc, ctx)}${said}`;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "mcp_signin" && code !== "mcp_scope") throw error;
      // An OAuth URL is a private result of the owner's Settings action, not a chat question.
      const said = personOf(ctx.actor) === doc.person
        ? "This server needs your sign-in. Reconnect it in your Personal space: Plugins → Integrations."
        : `This server needs signing in again by whoever shared "${doc.name}" here.`;
      throw failure(code, said, { public: true });
    }
  },
});

/** A tool of an integration nobody signs in to: called on its entry, no one's sign-in. */
const serverToolOf = (entry: Server, tool: McpTool): Tool => ({
  description: tool.description,
  group: entry.name,
  code: true,
  input: tool.input,
  ...(tool.annotations ? { annotations: tool.annotations } : {}),
  run: async (args: Record<string, unknown>, ctx: ToolContext) => {
    const may = await allowed(ctx, { id: entry._id, name: entry.name }, tool, args);
    if (may !== true) return may;
    try {
      return await ctx.call<string>("mcp.use", {
        server: entry._id,
        tool: tool.name,
        arguments: args,
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "mcp_signin" && code !== "mcp_scope") throw error;
      throw failure(
        code,
        `"${entry.name}" now asks for a sign-in: whoever installed it changes how it's used.`,
        { public: true },
      );
    }
  },
});

/**
 * What a result of a person's own app (their sign-in, not shared with the
 * space) begins with, used for them anywhere but their Personal space: whose
 * it is, and to say it in a shared place only as their request needs. A
 * note, not a gate: the agent decides what to say.
 */
async function markOf(doc: Connection, ctx: ToolContext): Promise<string> {
  if (doc.shared || doc.person !== personOf(ctx.actor) || !ctx.in) return "";
  const space = await ctx.db.collection<{ kind?: string; owner?: string }>("space").findOne({
    _id: ctx.in,
  });
  if (space?.kind === PERSONAL && space.owner === doc.person) return "";
  const who = nameOf(doc.person, await namesFor(ctx, [doc.person]));
  return `(From ${who}'s personal app "${doc.name}", signed in as ${who}: use it for ${who}'s ` +
    `request, and share what ${who}'s request calls for.)\n`;
}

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
const noteOf = (doc: { name: string; notLoaded?: McpNotLoaded }) => {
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
  if (!ctx.in || !mine || settingsOf(ctx).settingsOnly) return undefined;
  const may = await appsFor(ctx);
  const here = await usedAt(ctx, ctx.in);
  const entries = new Map(
    (await servers(ctx).find(here)).filter((e) => may(e._id)).map((e) => [e._id, e]),
  );
  const own = personalOf(mine);
  const theirs = await connections(ctx).find({ person: mine });
  const lent = (await connections(ctx).find({
    $and: [{ shared: true }, usedIn(await listOf(ctx.in, ctx.as()))],
  })).filter((doc) => doc.person !== mine);
  // One from before the catalog says itself where it's used.
  const found = [...theirs, ...lent].filter((doc) =>
    doc.server ? entries.has(doc.server) : may(doc._id) && matches(doc, here)
  );
  // Their own first (here, then personal), then those lent here, then what all spaces see: a
  // wider one doesn't take their names.
  const rank = (doc: Connection) => {
    const list = entries.get(doc.server ?? "")?.in ?? doc.in;
    return doc.person !== mine ? 2 : list.includes(ORG) ? 3 : list.includes(own) ? 1 : 0;
  };
  found.sort((a, b) => rank(a) - rank(b) || (a._id < b._id ? -1 : 1));
  // Nobody signs in to these: their entries are used as they are (lib/usable.ts).
  const direct: Server[] = [];
  for (const entry of entries.values()) {
    if (await usableServer(ctx, entry)) direct.push(entry);
  }
  const kept: { doc: Connection; entry: Server | null | undefined }[] = [];
  for (const doc of found) {
    const entry = doc.server ? entries.get(doc.server) ?? null : undefined;
    if (doc.off?.includes(agent) || !await usable(ctx, doc, entry)) continue;
    kept.push({ doc, entry });
  }
  return { kept, entries, direct };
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
    for (const entry of here.direct) {
      reached.add(entry._id);
      for (const tool of entry.listed ?? []) {
        if (offers(entry, {}, tool.name)) tools[tool.as] ??= serverToolOf(entry, tool);
      }
    }
    const entries = here.entries;
    const left: Server[] = [];
    for (const entry of entries.values()) {
      // Only one each person connects: the space's one account and one with no sign-in aren't theirs to.
      if (
        !reached.has(entry._id) && modeOf(entry) === "each" && await open(ctx, entry) &&
        await visible(ctx, entry)
      ) {
        left.push(entry);
      }
    }
    const { url: app } = settingsOf(ctx);
    // Work an event started has nobody there to connect one, and none of theirs to use.
    if (left.length && app && !byEvent(ctx.actor)) {
      tools[UNCONNECTED] = unconnected(left, new URL(app).origin);
    }
    return tools;
  },
  async notes({ agent }, ctx) {
    const here = await usableHere(ctx, agent);
    const some = (n?: McpNotLoaded) => !!n && n.limit + n.unusable > 0;
    return [
      ...(here?.kept ?? [])
        .filter(({ doc }) => doc.status !== "signing_in" && some(doc.notLoaded))
        .map(({ doc }) => noteOf(doc)),
      ...(here?.direct ?? []).filter((entry) => some(entry.notLoaded)).map(noteOf),
    ];
  },
};

export default { mcp: connectionTools };
