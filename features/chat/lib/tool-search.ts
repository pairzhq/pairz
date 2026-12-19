/**
 * A turn's tools when they're many: past `toolSearch.above` (16), it's offered
 * the tools marked `always` (and those the app names) as themselves, and two
 * that stand for the rest, the same every turn so the prompt's cache holds:
 * `search_tools`, finding them by what they do (lib/search.ts), with their
 * schemas, and `call_tool`, calling one. A call through `call_tool` is the
 * call itself, as if it were offered (the turn runs it as any other: same
 * checks, same asks, same step), so nothing differs but how it was found.
 * At `above` or under, every tool is offered as itself, as before.
 *
 * Past it, `run_code` too, unless it's off: JavaScript calling the tools marked `code` (those
 * that never wait on anyone), each call as `call_tool` would make it, in a sandbox that reaches
 * nothing else (lib/run-code.ts). What a chain of calls finds stays in the code: only what it
 * returns comes back to the model.
 *
 * The app's tools and its tool sources' (a person's MCP servers) alike: each
 * is an entry with its group (`group`, a server's name, else the word its
 * name ends with), which `search_tools` lists, with what's missing (`notes`).
 */
import { CODE_LIMITS } from "./code-limits.ts";
import type { LlmTool } from "../../models/contract.ts";
import { search } from "./search.ts";
import type { ToolAnnotations } from "./types.ts";

export const SEARCH_TOOLS = "search_tools";
export const CALL_TOOL = "call_tool";
export const RUN_CODE = "run_code";

/** One of a turn's tools, with what decides where it's offered. */
export type Listed = LlmTool & {
  always?: boolean;
  group?: string;
  annotations?: ToolAnnotations;
  code?: boolean;
};

/**
 * A turn's tools: those it's offered, and, past the threshold, those it finds. At the threshold
 * or under there's no `search_tools` to say what's missing: `told`, for its instructions.
 */
export type ToolPlan = {
  offered: LlmTool[];
  found?: Map<string, Listed>;
  told?: string[];
  /** What `run_code`'s code may call, where it's offered. */
  code?: Set<string>;
  /** How long its run may take, in ms, as its description says. */
  codeMs?: number;
};

/** The word a tool's name ends with, as what it works on: `create_card`, card; `browser`, itself. */
export const groupOf = (tool: Listed) =>
  tool.group ?? tool.name.split("_").at(-1)!.replace(/([^s])s$/, "$1");

const bare = ({ name, description, input }: LlmTool): LlmTool => ({ name, description, input });

/** Which of `all` a turn offers as themselves, past `above`; the rest are found. */
export function planTools(
  given: Listed[],
  above: number,
  notes: string[] = [],
  code: number | false = CODE_LIMITS.ms,
): ToolPlan {
  // One tool to a name, the first: never two `web_search`es offered or found.
  const all = [...new Map(given.toReversed().map((t) => [t.name, t])).values()].toReversed();
  if (all.length <= above) {
    return { offered: all.map(bare), ...(notes.length ? { told: notes } : {}) };
  }
  const found = new Map(all.filter((t) => !t.always).map((t) => [t.name, t]));
  const coded = code !== false ? all.filter((t) => t.code).map((t) => t.name) : [];
  return {
    offered: [
      ...all.filter((t) => t.always).map(bare),
      searchTool(found, notes),
      CALL,
      ...(coded.length && code !== false
        ? [runTool(all.filter((t) => t.always && t.code).map((t) => t.name), code)]
        : []),
    ],
    found,
    ...(coded.length && code !== false ? { code: new Set(coded), codeMs: code } : {}),
  };
}

/** `search_tools`, its words saying what there is to find, group by group. */
function searchTool(found: Map<string, Listed>, notes: string[]): LlmTool {
  const counts = new Map<string, number>();
  for (const tool of found.values()) {
    counts.set(groupOf(tool), (counts.get(groupOf(tool)) ?? 0) + 1);
  }
  const groups = [...counts].map(([group, n]) => `${group} (${n})`).join(", ");
  return {
    name: SEARCH_TOOLS,
    description: "Finds tools you have beyond these, by what they do. Describe the job in words " +
      "(not a guessed name); it answers the best matches, each with its input schema, to call " +
      `with ${CALL_TOOL}. What there is, by group: ${groups}.` +
      (notes.length ? ` ${notes.join(" ")}` : ""),
    input: {
      type: "object",
      properties: {
        query: { type: "string", maxLength: 500, description: "The job, in words." },
        group: { type: "string", description: "Only this group's tools (a server's name, say)." },
        limit: { type: "integer", minimum: 1, maximum: 10, description: "How many (5)." },
      },
      required: ["query"],
    },
  };
}

const CALL: LlmTool = {
  name: CALL_TOOL,
  description: `Calls a tool ${SEARCH_TOOLS} found, by its name, with arguments as its input ` +
    "schema says. It runs as if you'd called it yourself.",
  input: {
    type: "object",
    properties: {
      name: {
        type: "string",
        maxLength: 128,
        description: `Its name, as ${SEARCH_TOOLS} gave it.`,
      },
      arguments: { description: "Its arguments: an object, as its input schema says." },
    },
    required: ["name"],
  },
};

/** `run_code`, naming the tools offered as themselves it can call too (`mine`), and its time (`ms`). */
const runTool = (mine: string[], ms: number): LlmTool => ({
  name: RUN_CODE,
  description: "Runs JavaScript (an async function's body) that calls tools as " +
    "`await tools.<name>(args)`, and answers only what it returns: for chaining calls and " +
    "filtering what they find, without each result coming back to you. It can call the tools " +
    `${SEARCH_TOOLS} marks code: true` + (mine.length ? `, and ${mine.join(", ")}` : "") +
    "; nothing else is reachable (no fetch, files or imports). A tool that would need " +
    `someone's yes fails there: use ${CALL_TOOL}. At most ${ms / 1000} s, 50 calls and 100,000 ` +
    "characters back; what it console.logs comes back too.",
  input: {
    type: "object",
    properties: {
      code: {
        type: "string",
        maxLength: 20_000,
        description: "The body: `const r = await tools.list_files({}); return r.length;`",
      },
    },
    required: ["code"],
  },
});

/** What `search_tools` answers: the best matches, with their schemas, as JSON; or why none. */
export function searched(found: Map<string, Listed>, input: unknown): string {
  const { query, group, limit } = (input ?? {}) as {
    query?: unknown;
    group?: unknown;
    limit?: unknown;
  };
  if (typeof query !== "string" || !query.trim()) {
    return "Error: say what the tool should do (query).";
  }
  const entries = [...found.values()]
    .map((tool) => ({ ...tool, source: groupOf(tool) }))
    .filter((e) => typeof group !== "string" || e.source === group);
  const most = Math.min(Math.max(typeof limit === "number" ? Math.floor(limit) : 5, 1), 10);
  const hits = search(entries, query, most);
  if (!hits.length) return "No tool matched: try other words, or no group.";
  return JSON.stringify(hits.map((t) => ({
    name: t.name,
    group: t.source,
    description: t.description,
    input: t.input,
    ...(t.annotations ? { annotations: t.annotations } : {}),
    ...(t.code ? { code: true } : {}),
  })));
}

/**
 * The call `call_tool` stands for: the tool it names, one this turn has, and its arguments (an
 * object, or JSON of one); else what's wrong, for the model.
 */
export function unwrapped(
  input: unknown,
  has: (name: string) => boolean,
): { name: string; input: Record<string, unknown> } | string {
  const { name, arguments: given = {} } = (input ?? {}) as { name?: unknown; arguments?: unknown };
  if (typeof name !== "string" || !has(name)) {
    return `Error: No tool "${String(name)}" here: find one with ${SEARCH_TOOLS}.`;
  }
  let args = given;
  if (typeof args === "string") {
    try {
      args = JSON.parse(args);
    } catch {
      return "Error: Its arguments aren't JSON: give them as an object.";
    }
  }
  if (typeof args !== "object" || args === null || Array.isArray(args)) {
    return "Error: Its arguments must be an object.";
  }
  return { name, input: args as Record<string, unknown> };
}
