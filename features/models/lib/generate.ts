/** Calling a model: the model choice resolved, fallbacks, state, and its use told. */
import type { Actor, Context, ReadContext } from "../../../runtime/mod.ts";
import { failure, invalid } from "../../../runtime/mod.ts";
import {
  adapterFor,
  loadCatalog,
  type Media,
  type ModelInfo,
  type ModelRef,
  type Provider,
  resolve,
  type Resolved,
} from "./choice.ts";
import { filesFor } from "./files.ts";
import { calledBy } from "./provider.ts";
import { backoff, quietly, RETRY, SILENCE, transient, wait } from "./retry.ts";
import { keyed, mayRun, type ModelUse, unasked, used } from "./use.ts";
import { measure } from "./telemetry.ts";
import {
  type Effort,
  EFFORTS,
  type LlmAdapter,
  type LlmChunk,
  type LlmMessage,
  type LlmSettings,
  type LlmState,
  type LlmTool,
  type StopReason,
  type ToolCall,
  type Usage,
} from "./types.ts";

/**
 * What a call needs: providers, adapters, cancellation, who it's for (a
 * provider's `headers` hear it), and where to say what it used.
 */
type Reach = Pick<Context, "resources" | "adapters" | "signal"> & {
  as?: Context["as"];
  actor?: Actor;
  call?: ReadContext["call"];
  use?: Context["use"];
  metrics?: Context["metrics"];
};

export type Generate = {
  /** `"provider/model"`, an alias, settings around one (`{ model, effort }`), or a list tried in order. */
  model: ModelRef;
  instructions?: string;
  messages: LlmMessage[];
  tools?: LlmTool[];
  /** What the call is for (thread, agent, purpose…): its use's tags. */
  tags?: Record<string, string>;
};

export type Completion = {
  text: string;
  toolCalls: ToolCall[];
  /** What the call used, and which model answered. */
  usage?: Usage & { model?: string };
  state?: LlmState;
  /** How it ended, when its adapter said. */
  stop?: StopReason;
};

/** Throws when a model can't take its settings: an effort it has no level for. */
function checkSettings(m: Resolved) {
  const { effort } = m.settings as LlmSettings;
  if (effort === undefined) return;
  if (!EFFORTS.includes(effort)) {
    throw invalid(`"${m.id}": effort "${effort}" isn't one of ${EFFORTS.join(", ")}`);
  }
  const reasoning = m.info?.reasoning;
  if (reasoning === undefined) return; // Not in the catalog: the provider decides.
  if (reasoning === false) {
    if (effort === "none") return;
    throw invalid(`"${m.id}" doesn't reason: it takes no effort`);
  }
  if (reasoning.effort) {
    const levels = [...(reasoning.toggle ? ["none"] : []), ...reasoning.effort];
    if (levels.includes(effort)) return;
    throw invalid(`"${m.id}" takes effort ${levels.join(", ")}; not "${effort}"`);
  }
  if (reasoning.budget || reasoning.toggle) return;
  throw invalid(`"${m.id}" reasons on its own: it takes no effort`);
}

/** The models a choice names, in order, each checked: its provider, adapter and settings. */
export function chooseModels(
  ctx: Pick<Context, "resources" | "adapters">,
  model: ModelRef,
): Resolved[] {
  const resolved = resolve(ctx.resources, model);
  for (const m of resolved) {
    adapterFor(ctx.adapters, "llm", m);
    checkSettings(m);
  }
  return resolved;
}

const providerOf = (id: string) => id.slice(0, id.indexOf("/"));

/**
 * State goes back to models of the provider that wrote it (`same`: only to
 * the model itself; `none`: to nobody); another provider's is left out.
 */
const stateFor = (id: string, same: "provider" | "model" | "none") => (message: LlmMessage) => {
  const by = message.role === "assistant" ? message.state?.by : undefined;
  if (!by && (same !== "none" || message.role !== "assistant" || !message.state)) return message;
  if (by && same !== "none" && (same === "model" ? by === id : providerOf(by) === providerOf(id))) {
    return message;
  }
  const { state: _, ...rest } = message as Extract<LlmMessage, { role: "assistant" }>;
  return rest;
};

/**
 * The states a call's messages go with, in the order to try them: as they
 * can go (another of the provider's models' too), then, refused, without
 * another's, then without any.
 */
function samesFor(id: string, messages: LlmMessage[]) {
  const borrowed = messages.some((message) =>
    message.role === "assistant" && message.state?.by && message.state.by !== id &&
    providerOf(message.state.by) === providerOf(id)
  );
  const stated = messages.some((message) => message.role === "assistant" && message.state);
  return [
    ...(borrowed ? ["provider" as const] : []),
    "model" as const,
    ...(stated ? ["none" as const] : []),
  ];
}

/** What a model that ran out of room thinking is told, on its way back: answer with what it has. */
export const OUT_OF_ROOM =
  "You ran out of room while thinking. Answer now, briefly, from what you've worked out.";

/**
 * A model that spent its whole output limit thinking, told to answer and
 * then a level lower: the next model's turn, or the call's failure. Trying
 * it again won't help (`final`).
 */
const outOfRoom = (id: string) =>
  Object.assign(
    failure(
      "out_of_room",
      `${id} ran out of room while thinking: it spent its whole output limit before answering`,
    ),
    { final: true },
  );

/**
 * The effort a level below `effort`, among those the model takes (the
 * catalog's, in models.dev's order); none when it's the lowest, unset, or
 * the catalog doesn't say.
 */
export function lowerEffort(
  effort: Effort | undefined,
  info: ModelInfo | undefined,
): Effort | undefined {
  const reasoning = info?.reasoning;
  if (!effort || !reasoning) return undefined;
  const takes = (level: Effort) =>
    level === "none"
      ? !!reasoning.toggle || !!reasoning.effort?.includes(level)
      : reasoning.effort
      ? reasoning.effort.includes(level)
      : !!reasoning.budget;
  const levels = EFFORTS.filter(takes);
  const at = levels.indexOf(effort);
  return at > 0 ? levels[at - 1] : undefined;
}

/** A provider refusing the request as given: worth one try without another model's state. */
const refused = (error: unknown) => (error as { status?: number }).status === 400;

/**
 * A refusal of the state it was sent (thinking bound to a conversation that
 * has changed since: summarized, its instructions edited): worth one more try
 * without any.
 */
const stale = (error: unknown) =>
  refused(error) &&
  /thinking|signature|reasoning|encrypted|bound to a different/i.test(
    String((error as Error).message),
  );

/** The tags a log line names a call by: where and whose, never what was said. */
const NAMED = ["thread", "agent", "turn", "space", "purpose"];

/** A call, as a log line names it: ` [thread=… agent=…]`, or nothing. */
const whereOf = (request: Generate) => {
  const where = Object.entries(request.tags ?? {})
    .filter(([name]) => NAMED.includes(name)).map(([name, value]) => `${name}=${value}`).join(" ");
  return where ? ` [${where}]` : "";
};

/**
 * Says on the process's log that a model of a list didn't answer, and the
 * next will: why (its error's code and words), how long it had run and
 * whether it was thinking, and for what (the request's thread, agent,
 * turn). So a model that keeps handing over (a person's plan falling back
 * to an API key) can be looked into after.
 */
function handedOver(
  request: Generate,
  from: string,
  to: string,
  error: unknown,
  ran?: { ms: number; thinking: boolean },
) {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  const words = String((error as Error)?.message ?? error).replace(/\s+/g, " ").slice(0, 300);
  console.warn(
    `models: ${from} didn't answer` +
      (ran ? ` after ${(ran.ms / 1000).toFixed(1)} s${ran.thinking ? ", thinking" : ""}` : "") +
      ` (${String(code ?? status ?? "error")}: ${words}); ${to} answers instead` +
      whereOf(request),
  );
}

/**
 * Says on the process's log that a call stopped at its output limit: its
 * answer cut short, or, with nothing written, what's done next (`then`).
 */
function cutOff(request: Generate, id: string, maxTokens: number | undefined, then?: string) {
  console.warn(
    `models: ${id} stopped at its output limit (stop: length` +
      (maxTokens ? `, maxTokens ${maxTokens}` : "") + ")" +
      (then ? ` with nothing written; ${then}` : ", its answer cut short") + whereOf(request),
  );
}

/** An error's code as a usage tag says it: its code, else its HTTP status, else "error". */
const whyOf = (error: unknown) => {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  return String(code ?? status ?? "error");
};

/**
 * Streams a model's answer: text, tool calls, state, how it stopped and
 * usage, as they come (its state and stop once it's done).
 * A call that breaks (the network, nothing coming for the provider's
 * `silence`, a provider timing out or busy) is tried again, longer waits
 * apart, for the provider's `retry`: a `retry` chunk says what came is void,
 * and when it tries next. With a list, a model that fails before writing
 * anything hands over to the next at once (the last one is tried again). A
 * provider's thinking goes back to any of its models; if one refuses another
 * model's, the call is made again with its own only. A model the org can't
 * spend on hands over too, to one it can (its own key, a person's plan);
 * with none, that's what it's told. Each hand-over is logged
 * (`handedOver`), and the model that answers instead says so on its usage
 * (`fallback`: the first that didn't, `fallbackWhy`: its error's code).
 *
 * A model that stops at its output limit (`length`) with nothing written,
 * having spent it all thinking, is asked again with what it thought (its
 * state, as a next step sends it) and told to answer (`OUT_OF_ROOM`); still
 * nothing, once more an effort lower (`lowerEffort`), when it has one; still
 * nothing, it fails `out_of_room`, and the next model answers. Each call's
 * use is told as any, tagged with how it stopped (`stop`) when that wasn't
 * `end`; one that broke, or was stopped, before its provider said what it
 * used, as `failed`. Blanks it writes first wait to be followed by more: blanks
 * alone are nothing written.
 */
export async function* generate(ctx: Reach, request: Generate): AsyncGenerator<LlmChunk> {
  await loadCatalog();
  const choices = chooseModels(ctx, request.model);
  let stopped: unknown;
  /** The first model that didn't answer, and why: what the one that does says on its usage. */
  let fallback: { from: string; why: string } | undefined;
  for (const [i, choice] of choices.entries()) {
    let m: Resolved;
    try {
      m = await keyed(ctx, choice);
      await mayRun(ctx, m, "llm", request.tags);
    } catch (error) {
      if ((error as { final?: boolean }).final) stopped ??= error;
      // No key for this one, or no credits: the next, if there is one.
      if (i === choices.length - 1) throw stopped ?? error;
      handedOver(request, choice.id, choices[i + 1].id, error);
      fallback ??= { from: choice.id, why: whyOf(error) };
      continue;
    }
    const adapter = adapterFor<LlmAdapter>(ctx.adapters, "llm", m);
    const { maxTokens, temperature, options } = m.settings as LlmSettings;
    let { effort } = m.settings as LlmSettings;
    // What this model reads besides text, that its adapter can send.
    const reads = (m.settings.input as Media[] | undefined) ?? m.info?.input ?? [];
    const media = reads.filter((medium) => adapter.media?.includes(medium));
    let wrote = false;
    // A broken call is tried again, waiting longer each time, until `retry` ms have gone by.
    const { silence = SILENCE, retry = RETRY } = m.endpoint as Provider;
    let until = Date.now() + retry;
    // Out of room thinking, it's asked again: told to answer (rung 1), then an effort lower (2).
    let rung = 0;
    let messages = request.messages;
    let sames = samesFor(m.id, messages);
    for (let s = 0, attempt = 0;;) {
      const same = sames[s];
      const call = measure(ctx.metrics, m, "chat");
      const quiet = new AbortController();
      const began = Date.now();
      /** Tells who listens (the usage feature) what this call used, wherever it's made. */
      const tell = (
        quantities: ModelUse["quantities"],
        more: Record<string, string> = {},
        failed?: true,
      ) => {
        const tags = {
          ...m.tags,
          ...request.tags,
          ...more,
          ...(fallback ? { fallback: fallback.from, fallbackWhy: fallback.why } : {}),
        };
        return used(ctx, {
          type: "llm",
          subject: m.id,
          catalog: m.catalog,
          quantities,
          ...(Object.keys(tags).length ? { tags } : {}),
          ...(failed ? { failed } : {}),
        });
      };
      // Told, or over with nothing to tell: else it broke, or was let go of, before its count.
      let settled = false;
      const unsettled = async () => {
        if (settled) return;
        settled = true;
        await tell({}, {}, true);
      };
      let thinking = false;
      // Kept until the call ends: its state and how it stopped go with an answer.
      let state: LlmState | undefined;
      let stop: StopReason | undefined;
      // Blanks written first, until something follows them.
      let blank = "";
      try {
        for await (
          const chunk of quietly(
            adapter.generate({
              connection: { ...calledBy(m.endpoint, ctx), model: m.model },
              effort,
              maxTokens,
              temperature,
              options,
              info: m.info,
              ...(request.tags ? { tags: request.tags } : {}),
              instructions: request.instructions,
              messages: filesFor(media, messages.map(stateFor(m.id, same))),
              tools: request.tools ?? [],
              signal: AbortSignal.any([ctx.signal, quiet.signal]),
            }),
            silence,
            quiet,
          )
        ) {
          if (chunk.type === "state") {
            const { tokens } = chunk.state;
            state = { by: m.id, data: chunk.state.data, ...(tokens ? { tokens } : {}) };
          } else if (chunk.type === "stop") stop = chunk.reason;
          else if (chunk.type === "usage") {
            const { type: _, model: __, ...quantities } = chunk;
            call.usage(quantities);
            settled = true;
            await tell(quantities, stop && stop !== "end" ? { stop } : {});
            yield { ...chunk, model: m.id };
          } else if (chunk.type === "thinking") {
            // At work, nothing written yet: the silence it ends isn't a dropped call.
            thinking = true;
            yield chunk;
          } else if (chunk.type === "waking") {
            // Its computer is waking: nothing written, so failing after it still hands over.
            yield chunk;
          } else if (chunk.type === "text" && !wrote && !chunk.text.trim()) {
            blank += chunk.text;
          } else {
            wrote = true;
            call.first();
            if (blank) yield { type: "text", text: blank };
            blank = "";
            yield chunk;
          }
        }
        settled = true;
        if (stop === "length" && !wrote) {
          // Thought to its limit, with nothing to show: asked again, or the next model's turn.
          const lower = rung === 1 ? lowerEffort(effort, m.info) : undefined;
          if (rung === 0 || lower) {
            call.end();
            cutOff(
              request,
              m.id,
              maxTokens,
              lower
                ? `tried again at effort ${lower}, told to answer`
                : "tried again, told to answer",
            );
            rung++;
            if (lower) effort = lower;
            messages = [
              ...request.messages,
              ...(state ? [{ role: "assistant" as const, state }] : []),
              { role: "user", text: OUT_OF_ROOM },
            ];
            sames = samesFor(m.id, messages);
            s = 0;
            attempt = 0;
            until = Date.now() + retry;
            continue;
          }
          // A failure as any other (below): the next model, or the call fails.
          cutOff(request, m.id, maxTokens, "it ran out of room");
          throw outOfRoom(m.id);
        }
        call.end();
        if (stop === "length") cutOff(request, m.id, maxTokens);
        if (blank) yield { type: "text", text: blank };
        if (state) yield { type: "state", state };
        if (stop) yield { type: "stop", reason: stop };
        return;
      } catch (error) {
        call.end(error);
        // One that never reached its provider used nothing: there's nothing to tell.
        if (unasked(error)) settled = true;
        else await unsettled();
        if (ctx.signal.aborted) throw error;
        // A final failure (out of room) is what's told if the rest fail too: a later failure that
        // isn't final mustn't make the turn be delivered again, running this model's ladder anew.
        if ((error as { final?: boolean }).final) stopped ??= error;
        // With another model to hand over to, and nothing written, it hands over instead.
        const pause = backoff(attempt + 1);
        const alone = i === choices.length - 1 || wrote;
        if (alone && transient(error) && Date.now() + pause <= until) {
          attempt++;
          yield { type: "retry", attempt, wait: pause, reason: (error as Error).message };
          await wait(pause, ctx.signal);
          if (ctx.signal.aborted) throw error;
          wrote = false;
          continue;
        }
        // A break it tried again for as long as it should is final: nobody tries it again.
        const out = transient(error) ? Object.assign(error as Error, { final: true }) : error;
        if (wrote) throw out;
        const next = sames[s + 1];
        if (next && (next === "model" ? refused(error) : stale(error))) {
          s++;
          continue;
        }
        // The last one failed, having been stopped earlier: that's what to tell them.
        if (i === choices.length - 1) throw stopped ?? out;
        handedOver(request, m.id, choices[i + 1].id, error, {
          ms: Date.now() - began,
          thinking,
        });
        fallback ??= { from: m.id, why: whyOf(error) };
        break;
      } finally {
        // Whoever reads it stopped listening: the provider had said nothing yet.
        await unsettled();
      }
    }
  }
}

/** The whole answer at once. `onText` hears the text as it streams (again, after a retry). */
export async function complete(
  ctx: Reach,
  request: Generate,
  onText?: (text: string) => void,
): Promise<Completion> {
  const answer: Completion = { text: "", toolCalls: [] };
  for await (const chunk of generate(ctx, request)) {
    if (chunk.type === "text") {
      answer.text += chunk.text;
      onText?.(chunk.text);
    } else if (chunk.type === "tool_call") answer.toolCalls.push(chunk.call);
    else if (chunk.type === "state") answer.state = chunk.state;
    else if (chunk.type === "stop") answer.stop = chunk.reason;
    else if (chunk.type === "retry") {
      // What came before the break is void: the answer starts over.
      answer.text = "";
      answer.toolCalls = [];
      delete answer.state;
      delete answer.stop;
    } else if (chunk.type === "usage") {
      const { type: _, ...usage } = chunk;
      answer.usage = usage;
    }
  }
  return answer;
}
