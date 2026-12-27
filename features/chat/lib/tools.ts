/**
 * Running one of the app's tools, as an agent's turn does: chat's tool
 * runner, for whoever else runs them (the MCP interface: a model outside
 * calling them), so a tool runs and reads the same however it's called.
 *
 * - `runTool`: its input checked against its schema, then run; what it
 *   returns as text (JSON unless it's text already); a throw, or input that
 *   doesn't fit, as `Error: <why>` (`toldOf`: a public failure's words, else
 *   only that it failed, logged), with the error itself beside it (and
 *   `unchecked` when the input didn't fit: it isn't the tool's input). What
 *   it returns is kept small (`kept`): its files, and the rest of a long one,
 *   become the conversation's files. What
 *   input doesn't fit says is about the caller's own input: public (see the
 *   runtime's `failure`). An agent's turn and an MCP server's call run it
 *   on the record, as `chat.tool` (`ranOf`: what the record keeps of it).
 * - `toolText`: what a call's result reads as to a model: its tool's
 *   `tool:<name>` View (`llm`), else the result's own text.
 */
import {
  type Context,
  type Description,
  failure,
  isPublic,
  type Resources,
  type Viewer,
} from "../../../runtime/mod.ts";
import { outsideOf } from "../../spaces/contract.ts";
import type { Posted } from "../actions/chat.post.ts";
import { check } from "./agents.ts";
import { kept } from "./kept.ts";
import { type Refused, refusedShare } from "./share.ts";
import type { ActionTool, Step, Tool, ToolContext, ToolSource } from "./types.ts";

/** Each `tools` resource's tools, made once: an Action's entry as the tool it is. */
const made = new WeakMap<object, Record<string, Tool>>();

/**
 * The app's tools: the `tools` resource, each entry that names an Action
 * (`{ action }`) made the tool it is, its input and description the Action's
 * (its `actions`, else `describe()`'s), its run a call of the Action; every
 * input `closed`. Wherever the app's tools are listed or run (a
 * turn, a prompt, MCP, a startup check), they're these. An entry naming an Action no feature declares throws.
 */
export function toolsOf(app: {
  resources: Resources;
  actions?: Readonly<Record<string, { description?: string; input?: unknown }>>;
  describe?(): Description;
}): Record<string, Tool> {
  const entries = (app.resources.tools ?? {}) as Record<string, Tool | ActionTool>;
  const kept = made.get(entries);
  if (kept) return kept;
  const actions = app.actions ?? app.describe?.().actions ?? {};
  const tools: Record<string, Tool> = {};
  for (const [name, entry] of Object.entries(entries)) {
    if (!("action" in entry) || typeof (entry as { run?: unknown }).run === "function") {
      const tool = entry as Tool;
      tools[name] = tool.input ? { ...tool, input: closed(tool.input) as Tool["input"] } : tool;
      continue;
    }
    const { action, description, ...rest } = entry;
    const def = actions[action];
    if (!def) {
      throw new Error(`Tool "${name}" is the Action "${action}", which no feature declares`);
    }
    tools[name] = {
      ...rest,
      description: description ?? def.description ?? action,
      ...(def.input ? { input: closed(def.input) as Tool["input"] } : {}),
      run: (input, ctx) => ctx.call(action, input),
    };
  }
  made.set(entries, tools);
  return tools;
}

/**
 * A tool's input as it's offered and checked: each object that names its
 * fields takes no others unless it says so (`additionalProperties`), so a
 * model can't slip a field past what the tool means to take (a card's
 * `column` into a tool that only edits its text). The app's own tools only:
 * an outside server's tools (`toolSources`) keep their schemas as they are.
 */
export function closed(schema: unknown): unknown {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return schema;
  const s = schema as Record<string, unknown>;
  const out: Record<string, unknown> = { ...s };
  if (s.properties && typeof s.properties === "object") {
    out.properties = Object.fromEntries(
      Object.entries(s.properties).map(([key, value]) => [key, closed(value)]),
    );
    if (!("additionalProperties" in s)) out.additionalProperties = false;
  }
  if (s.items) out.items = Array.isArray(s.items) ? s.items.map(closed) : closed(s.items);
  for (const key of ["anyOf", "oneOf"]) {
    if (Array.isArray(s[key])) out[key] = (s[key] as unknown[]).map(closed);
  }
  return out;
}

/**
 * What the app's `toolSources` offer an agent here, beyond its `tools`. A
 * source that fails offers nothing this time: the turn goes on without it.
 */
export async function sourcedTools(
  ctx: Context,
  at: { agent: string; thread: string },
): Promise<Record<string, Tool>> {
  const sources = Object.entries((ctx.resources.toolSources ?? {}) as Record<string, ToolSource>);
  const fixed = toolsOf(ctx);
  const outside = outsideOf(ctx.actor);
  const found: Record<string, Tool> = {};
  for (const [key, source] of sources) {
    try {
      for (const [name, tool] of Object.entries(await source.tools(at, ctx))) {
        if (Object.hasOwn(fixed, name) || (outside && tool.outside === false)) continue;
        found[name] ??= tool;
      }
    } catch (error) {
      console.warn(`The tool source "${key}" failed:`, (error as Error).message);
    }
  }
  return found;
}

/**
 * What the app's `toolSources` say an agent should know here of what they don't offer (`notes`):
 * a source that fails says nothing this time.
 */
export async function sourcedNotes(
  ctx: Context,
  at: { agent: string; thread: string },
): Promise<string[]> {
  const sources = Object.entries((ctx.resources.toolSources ?? {}) as Record<string, ToolSource>);
  const notes: string[] = [];
  for (const [key, source] of sources) {
    try {
      notes.push(...await source.notes?.(at, ctx) ?? []);
    } catch (error) {
      console.warn(`The tool source "${key}" failed:`, (error as Error).message);
    }
  }
  return notes;
}

/** What a model is told of a failure whose words aren't for it. */
export const FAILED = "Something went wrong running that tool. Try again in a moment.";

/**
 * What a failed call tells the model that made it, the app's own or one
 * outside: a public failure's message (`failure(code, message, { public:
 * true })`), else only that it failed. The rest is logged, never told.
 */
export const toldOf = (error: unknown): string =>
  isPublic(error) && error instanceof Error && error.message
    ? error.message.slice(0, 1_000)
    : FAILED;

/**
 * What a call ran into: its output as the agent's step keeps it, what was
 * thrown, if anything, and whether its input didn't fit the tool's schema.
 */
export type ToolRun = { output: string; error?: unknown; unchecked?: true };

/**
 * Where a call runs (`chat.tool`'s `at`): who calls it, in which thread, for
 * what message, and the call's own id; in an agent's turn, its turn, hops,
 * step and chat (see `ToolContext`). `retry`: run again as itself after it
 * was cut short where nothing recorded it (MCP's receipt), else the call's
 * own `retry`. `approved`: the places its person said yes to sharing into,
 * which its agent's work carries for this call. `in`: its thread's space,
 * where what it sends is written (the tool itself works where its agent's
 * work is: `ctx.in`). `run`: a run with no agent, instead of a turn.
 */
export type ToolAt = Omit<ToolContext, keyof Context> & {
  retry?: boolean;
  approved?: string[];
  in?: string;
};

/** What a tool's context says of where it runs (`ToolContext`'s own fields), from `at`. */
export function placeOf(at: ToolAt): Omit<ToolContext, keyof Context> {
  const { retry: _, approved: __, in: ___, ...place } = at;
  return place;
}

/** Runs the tool `name` with `input`, as `ctx` (whose reach it has), where `at` says. */
export async function runTool(
  ctx: Context,
  name: string,
  input: unknown,
  at: ToolAt,
): Promise<ToolRun> {
  const place = placeOf(at);
  const tools = toolsOf(ctx);
  let tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
  if (!tool) {
    const sourced = await sourcedTools(ctx, at);
    tool = Object.hasOwn(sourced, name) ? sourced[name] : undefined;
  }
  const failed = (error: unknown) => {
    if (!isPublic(error)) {
      console.error(`The tool ${name} failed:`, error instanceof Error ? error.message : error);
    }
    return `Error: ${toldOf(error)}`;
  };
  const misfit = unchecked(name, tool, input);
  if (misfit || !tool) return misfit!;
  if (tool.outside === false && outsideOf(ctx.actor)) {
    const error = failure("forbidden", `An agent from outside can't use ${name}.`, {
      public: true,
    });
    return { output: failed(error), error };
  }
  try {
    const result = await tool.run(input as Record<string, unknown>, {
      ...ctx,
      ...place,
      retry: at.retry ?? ctx.retry,
    });
    const output = typeof result === "string" ? result : JSON.stringify(result);
    // Kept small: its files and the rest of a long one are the conversation's files.
    return { output: await kept(ctx, { thread: at.thread, in: ctx.in }, at.callId, output) };
  } catch (error) {
    return { output: failed(error), error };
  }
}

/**
 * A call to an unknown tool, or with input its schema refuses, as it comes to without running:
 * what's wrong, public (it's about the caller's own input), and `unchecked`. Else undefined.
 */
function unchecked(name: string, tool: Tool | undefined, input: unknown): ToolRun | undefined {
  try {
    if (!tool) throw new Error(`Unknown tool "${name}"`);
    check(name, tool)(input);
  } catch (error) {
    const told = Object.assign(error as Error, { public: true as const });
    return { output: `Error: ${toldOf(told)}`, error: told, unchecked: true };
  }
}

/**
 * What the record would keep of a call to `tool` whose input doesn't fit it, without running it
 * or recording it: for a caller that keeps a stranger's input that doesn't fit off the record (an
 * MCP server's call). Undefined when it fits.
 */
export const unfit = (name: string, tool: Tool, input: unknown): Ran | undefined => {
  const misfit = unchecked(name, tool, input);
  return misfit && ranOf(misfit);
};

/**
 * What the record keeps of a call (`chat.tool`'s answer), as plain data: its
 * output; failed, what its caller is told of it, and whether those words are
 * for anyone (`public`); input that didn't fit (`unchecked`); a write refused
 * as a share, where it would go (`share`, which its person is asked about);
 * and what it sent through `chat.post`: its message (`send_message`'s,
 * `sent`), its question (`asked`), the replies its step waits for
 * (`awaits`) or its run is owed (`owed`), and that it waits for a yes, where
 * no turn does (`waiting`).
 */
export type Ran = {
  output: string;
  failed?: { told: string; public?: true };
  unchecked?: true;
  share?: Refused;
  sent?: string;
  asked?: string;
  awaits?: string[];
  owed?: string[];
  waiting?: true;
};

/** A run, as the record keeps it, with what it sent (`posts`: `chat.post`'s answers). */
export function ranOf(ran: ToolRun, posts: Posted[] = []): Ran {
  const share = refusedShare(ran.error);
  const asked = posts.findLast((p) => p.asked)?.asked;
  const awaits = posts.flatMap((p) => p.awaits ?? []);
  const owed = posts.flatMap((p) => p.owed ?? []);
  return {
    output: ran.output,
    ...(ran.error !== undefined
      ? { failed: { told: toldOf(ran.error), ...(isPublic(ran.error) ? { public: true } : {}) } }
      : {}),
    ...(ran.unchecked ? { unchecked: true } : {}),
    ...(share ? { share } : {}),
    ...(asked ? { asked } : {}),
    ...(awaits.length ? { awaits: [...new Set(awaits)] } : {}),
    ...(owed.length ? { owed: [...new Set(owed)] } : {}),
  };
}

/**
 * A tool's context that keeps what its code sends with `chat.post` (a question to its person,
 * which its turn waits on), for its step: `posts`, in the order sent.
 */
export const posting = <C extends Context>(ctx: C, posts: Posted[]): C => ({
  ...ctx,
  call: async <R>(action: Parameters<Context["call"]>[0], input?: unknown) => {
    const result = await ctx.call<R>(action, input);
    if (action === "chat.post") posts.push(result as Posted);
    return result;
  },
});

/** What a call's result reads as to a model (`viewer`): its tool's View, else its output. */
export async function toolText(
  ctx: Pick<Context, "render">,
  call: Step,
  viewer: Viewer,
): Promise<string> {
  const shown = await ctx.render(`tool:${call.name}`, call, { viewer });
  return typeof shown === "string" ? shown : call.output;
}
