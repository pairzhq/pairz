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
 * limit, or unusable) are said: none goes missing unsaid.
 *
 * Up to `searchThreshold` tools (16), they're offered as they are. Past it,
 * two tools stand for all of them, the same every turn (so the prompt's cache
 * holds): `mcp_search`, finding tools by what they do (lib/search.ts), with
 * their schemas, and `mcp_call`, calling one found, its arguments checked
 * here first; the call itself goes through `mcp.use` as any other.
 */
import { failure, personOf, validator } from "../../../runtime/mod.ts";
import {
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
import { search } from "../lib/search.ts";

const toolOf = (doc: Connection, tool: McpTool): Tool => ({
  description: tool.description,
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

/** The one tool saying which connections' servers listed tools that weren't loaded, and why. */
export const NOT_LOADED = "mcp_tools_not_loaded";

/** What the servers that left tools out say, for the tool that says it. */
const shortOf = (docs: Connection[]) =>
  "Some MCP servers listed tools you weren't given: " + docs.map((doc) => {
    const { limit, unusable } = doc.notLoaded!;
    const why = [
      limit && `${limit} past the most a connection offers`,
      unusable && `${unusable} unusable (no name, or a schema or name this app can't take)`,
    ].filter(Boolean).join(", ");
    return `${doc.name}, ${limit + unusable} tools not loaded (${why})`;
  }).join("; ") + ". If the person needs one of them, tell them it isn't available here.";

const notLoaded = (docs: Connection[]): Tool => {
  const text = shortOf(docs);
  return {
    description: text,
    input: { type: "object", properties: {} },
    run: () => Promise.resolve(text),
  };
};

/** Past this many tools, `mcp_search` and `mcp_call` stand for them. */
export const SEARCH = "mcp_search";
export const CALL = "mcp_call";

type Offered = { doc: Connection; tool: McpTool; run: Tool };

function searchTool(offered: Map<string, Offered>, short: Connection[]): Tool {
  const counts = new Map<string, number>();
  for (const { doc } of offered.values()) counts.set(doc.name, (counts.get(doc.name) ?? 0) + 1);
  const servers = [...counts].map(([name, n]) => `${name} (${n} tool${n === 1 ? "" : "s"})`).join(
    ", ",
  );
  return {
    description: `Finds tools of this person's connected MCP servers: ${servers}. ` +
      "Describe the job in words (what it does, not a guessed name); it answers the best " +
      `matching tools, each with its input schema. Then call one with ${CALL}.` +
      (short.length ? ` ${shortOf(short)}` : ""),
    input: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 500, description: "The job, in words." },
        server: { type: "string", description: "Only this server's tools." },
        limit: { type: "integer", minimum: 1, maximum: 10, description: "How many (5)." },
      },
      required: ["query"],
    },
    run: (args: { query: string; server?: string; limit?: number }) => {
      const pool = [...offered.entries()].filter(([, o]) =>
        !args.server || o.doc.name === args.server
      );
      const found = search(
        pool,
        ([, { doc, tool }]) => ({
          server: doc.name,
          name: tool.name,
          description: tool.description,
          params: Object.keys((tool.input.properties ?? {}) as Record<string, unknown>),
        }),
        args.query,
        Math.min(args.limit ?? 5, 10),
      );
      if (!found.length) return Promise.resolve("No tool matched: try other words, or no server.");
      return Promise.resolve(JSON.stringify(
        found.map(([as, { doc, tool }]) => ({
          tool: as,
          server: doc.name,
          description: tool.description,
          input: tool.input,
          ...(tool.annotations ? { annotations: tool.annotations } : {}),
        })),
      ));
    },
  };
}

function callTool(offered: Map<string, Offered>): Tool {
  return {
    description: `Calls a tool ${SEARCH} found, by its name there, with arguments as its ` +
      "input schema says.",
    input: {
      type: "object",
      properties: {
        tool: { type: "string", maxLength: 64, description: `Its name, as ${SEARCH} gave it.` },
        arguments: { description: "Its arguments: an object, as its input schema says." },
      },
      required: ["tool"],
    },
    run: async (args: { tool: string; arguments?: unknown }, ctx: ToolContext) => {
      const found = offered.get(args.tool);
      if (!found) {
        throw failure("not_found", `No tool ${args.tool} here: find one with ${SEARCH}`, {
          public: true,
        });
      }
      let given = args.arguments ?? {};
      if (typeof given === "string") {
        try {
          given = JSON.parse(given);
        } catch {
          throw failure("invalid", "Its arguments aren't JSON: give them as an object", {
            public: true,
          });
        }
      }
      try {
        validator(found.tool.input, `${args.tool} arguments`)(given);
      } catch (error) {
        throw failure(
          "invalid",
          `${(error as Error).message}. Its input schema: ${JSON.stringify(found.tool.input)}`,
          { public: true },
        );
      }
      return await found.run.run(given as Record<string, unknown>, ctx);
    },
  };
}

const connectionTools: ToolSource = {
  async tools({ agent }, ctx) {
    const mine = personOf(ctx.actor);
    if (!ctx.in || !mine) return {};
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
    const offered = new Map<string, Offered>();
    const reached = new Set<string>();
    const short: Connection[] = [];
    for (const doc of found) {
      const entry = doc.server ? entries.get(doc.server) ?? null : undefined;
      if (doc.off?.includes(agent) || !await usable(ctx, doc, entry)) continue;
      if (doc.server) reached.add(doc.server);
      if (doc.status === "signing_in") continue;
      if (doc.notLoaded && doc.notLoaded.limit + doc.notLoaded.unusable) short.push(doc);
      for (const tool of doc.tools ?? []) {
        if (offers(entry, doc, tool.name) && !offered.has(tool.as)) {
          offered.set(tool.as, { doc, tool, run: toolOf(doc, tool) });
        }
      }
    }
    const left: Server[] = [];
    for (const entry of entries.values()) {
      if (!reached.has(entry._id) && await open(ctx, entry) && await visible(ctx, entry)) {
        left.push(entry);
      }
    }
    const { url: app, searchThreshold } = settingsOf(ctx);
    const tools: Record<string, Tool> = {};
    if (offered.size > searchThreshold) {
      tools[SEARCH] = searchTool(offered, short);
      tools[CALL] = callTool(offered);
    } else {
      for (const [as, { run }] of offered) tools[as] = run;
      if (short.length) tools[NOT_LOADED] = notLoaded(short);
    }
    if (left.length && app) tools[UNCONNECTED] = unconnected(left, new URL(app).origin);
    return tools;
  },
};

export default { mcp: connectionTools };
