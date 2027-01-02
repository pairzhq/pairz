/** An agent's turn: model calls and tool steps until it answers, or waits for replies. */
import {
  type Context,
  defineProcessor,
  type Event,
  personOf,
  principalOf,
} from "../../../runtime/mod.ts";
import type {
  LlmChunk,
  LlmMessage,
  LlmState,
  ModelRef,
  StopReason,
  ToolCall,
} from "../../models/contract.ts";
import type { Approval } from "../collections/approval.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import type { Posted } from "../actions/chat.post.ts";
import { asAgent, placeOfThread } from "../lib/acting.ts";
import { type AgentModel, agentsNamed, modelOf, now, SEND, turnOf } from "../lib/agents.ts";
import { ask, inCode } from "../lib/asks.ts";
import { envVar } from "../../../runtime/legacy-env.ts";
import { CODE_LIMITS, codeMs } from "../lib/code-limits.ts";
import { runCode } from "../lib/run-code.ts";
import { early, type Home } from "../lib/awaits.ts";
import { answer, isDone, stoppedSince, tookBy } from "../lib/delivery.ts";
import { type LiveWriter, liveWriter } from "../lib/live.ts";
import { originOf, sameWork, workingFor } from "../lib/origin.ts";
import { previewOf, type Refused, shareAsk } from "../lib/share.ts";
import { audience, nameOf, namesFor } from "../../spaces/contract.ts";
import { chatOf, placeIn, spaceIn, usedAt } from "../lib/chat-of.ts";
import { type Plan, think } from "../lib/steps.ts";
import {
  placeOf,
  posting,
  type Ran,
  ranOf,
  sourcedNotes,
  sourcedTools,
  type ToolAt,
  toolsOf,
  toolText,
} from "../lib/tools.ts";
import { cutFile, filesShown, toolFiles } from "../lib/kept.ts";
import {
  CALL_TOOL,
  planTools,
  RUN_CODE,
  SEARCH_TOOLS,
  searched,
  type ToolPlan,
  unwrapped,
} from "../lib/tool-search.ts";
import type { File } from "../collections/file.ts";
import {
  type Agent,
  cameWith,
  type Prompt,
  settingsOf,
  type Step,
  type ToolContext,
  type Turn,
} from "../lib/types.ts";

/** The turn's agent, carrying the places its person said yes to for one call (`approved`). */
type Acting = (approved?: string[]) => Context;

/**
 * The model it thinks with this turn: what the `agentModel` resource says for
 * it in this conversation and space (with the kind it works `like`, else its
 * name), when one says anything, else its own.
 */
async function modelFor(
  ctx: Context,
  name: string,
  agent: Agent,
  space?: string,
  thread?: string,
) {
  const [source] = Object.values((ctx.resources.agentModel ?? {}) as Record<string, AgentModel>);
  if (!source) return modelOf(agent);
  const chosen = await ctx.call<ModelRef | null>(source.action, {
    agent: agent.like ?? name,
    ...(space ? { space } : {}),
    ...(thread ? { thread } : {}),
  });
  return chosen ?? modelOf(agent);
}

export default defineProcessor({
  // A turn requested: by a message, or by the system, resuming one whose calls are all answered.
  on: "turn.requested",
  where: { agent: { $exists: true } },
  key: (event) => laneOf(turnOf(event)),
  run: async (ctx, event) => {
    const { agent, thread, by } = turnOf(event);
    // Whom it works for: who set it going, or, woken by a reply, the person it worked for. Only
    // the system says that (a call's wake, a parked turn's resume): a `by` anyone else emits is
    // ignored, so nobody's emit makes an agent work as someone else.
    const told = !ctx.actor || ctx.actor.kind === "system";
    const same = by && ctx.actor?.kind === by.kind && ctx.actor?.id === by.id;
    const actor = by && told && !same ? by : ctx.actor;
    // Only someone's turn needs to know where it works.
    const where = principalOf(actor) ? await placeOfThread(ctx, thread) : undefined;
    // What it is: the app's, or one people made that works where this thread is.
    const asker = asAgent(ctx, agent, thread, where, [], actor);
    const what = (await agentsNamed(asker, [agent]))[agent];
    if (!what) throw new Error(`No agent "${agent}" works here`);
    const acting: Acting = (approved) => asAgent(ctx, agent, thread, where, approved, actor, what);
    return await turn(acting(), event, acting, what);
  },
});

/**
 * A call that may be a share (somewhere not everyone could see all this work
 * may read): `attempt` tries it with the places its person said yes to, and
 * says which place it waits on (`share`), if any. That asks the person the
 * agent works for, as anything else is asked (lib/share.ts), with a question
 * the step waits on: the call runs again once they answer, and on their yes
 * (now, or before: in this conversation, for its routine) it's tried again
 * with that place approved. A contact's turn has nobody to ask: what it was
 * refused is what it reads.
 */
async function sharing(
  ctx: Context,
  acting: Acting,
  input: unknown,
  at: ToolAt,
  attempt: (approved: string[]) => Promise<Ran>,
): Promise<Ran> {
  const approved: string[] = [];
  let tried = await attempt(approved);
  const person = personOf(ctx.actor);
  for (let places = 0; person && tried.share && places < 8; places++) {
    const refused: Refused = tried.share;
    if (approved.includes(refused.to)) break;
    // Who'd see it there, and what it would say (its refusal's words, else the call's own).
    const preview = refused.preview ?? previewOf(input);
    const share = { ...await audience(ctx, refused.to), ...(preview ? { preview } : {}) };
    // Asked as the call: its question goes with what the call returns.
    const posts: Posted[] = [];
    const asking = posting({ ...acting(approved), ...placeOf(at) } as ToolContext, posts);
    const said = await ask(
      asking,
      shareAsk(share, { person, ...at, in: ctx.in, origin: originOf(ctx.actor) }),
    );
    if (said !== true) return ranOf({ output: said }, posts);
    approved.push(refused.to);
    tried = await attempt([...approved]);
  }
  return tried;
}

/**
 * Runs one of a step's calls, as its agent, on the record (`chat.tool`),
 * `send_message` too. A retried turn makes the same calls, told apart by
 * each one's id in their input: one that returned answers from the log, one
 * cut short runs again as itself. A write its tool makes that's refused as a
 * share (`needs_approval`) asks its person first (`sharing`).
 */
function runCall(
  ctx: Context,
  acting: Acting,
  call: { name: string; input: unknown },
  at: ToolAt,
): Promise<Ran> {
  return sharing(
    ctx,
    acting,
    call.input,
    at,
    (approved) =>
      acting(approved).call<Ran>("chat.tool", {
        name: call.name,
        input: call.input ?? {},
        at: { ...at, ...(approved.length ? { approved } : {}) },
      }),
  );
}

/**
 * A step's call, run: one of the tools it's offered, as itself (`runCall`); past the threshold,
 * `search_tools`, answered here from the turn's list, and `call_tool`, which is the call it
 * names, run just as that call would be. Any other is unknown.
 */
async function perform(
  ctx: Context,
  acting: Acting,
  call: { name: string; input: unknown },
  at: ToolAt,
  { offered, messaging, plan }: { offered: { name: string }[]; messaging: boolean; plan: ToolPlan },
): Promise<Ran & { calls?: Step[] }> {
  const direct = (name: string) =>
    (messaging && name === SEND) || offered.some((tool) => tool.name === name);
  const { found } = plan;
  if (found && call.name === SEARCH_TOOLS) return { output: searched(found, call.input) };
  if (plan.code && call.name === RUN_CODE) {
    return await coded(ctx, acting, call.input, at, plan.code, plan.codeMs);
  }
  if (found && call.name === CALL_TOOL) {
    const inner = unwrapped(
      call.input,
      (name) => found.has(name) || (direct(name) && name !== SEARCH_TOOLS && name !== CALL_TOOL),
    );
    if (typeof inner === "string") return { output: inner };
    const ran = await runCall(ctx, acting, inner, at);
    const schema = found.get(inner.name)?.input;
    // Its arguments didn't fit: what they should be, to try again.
    return ran.unchecked && schema
      ? { ...ran, output: `${ran.output} Its input schema: ${JSON.stringify(schema)}` }
      : ran;
  }
  return direct(call.name)
    ? await runCall(ctx, acting, call, at)
    : { output: `Error: Unknown tool "${call.name}"` };
}

/**
 * `run_code`: its code run (lib/run-code.ts), each tool it calls (one of `callable`) a call of
 * the turn's on the record, as `call_tool`'s would be, with its own id (`<callId>:<n>`, the same
 * again on a retry) and its own entry in the step (`calls`). None of them waits on anyone
 * (`code`): what would ask a person fails instead, and so does a write that needs a yes to share.
 * A stop (the turn's `signal`) ends it at once.
 */
async function coded(
  ctx: Context,
  acting: Acting,
  input: unknown,
  at: ToolAt,
  callable: Set<string>,
  ms = CODE_LIMITS.ms,
): Promise<Ran & { calls: Step[] }> {
  const calls: Step[] = [];
  const { code } = (input ?? {}) as { code?: unknown };
  if (typeof code !== "string" || !code.trim()) {
    return { output: "Error: give it the code to run (code).", calls };
  }
  let n = 0;
  const call = async (name: string, args: Record<string, unknown>) => {
    // Kept in the order the code made them, whatever order they end in.
    const slot = n++;
    const id = `${at.callId}:${n}`;
    const ran = callable.has(name)
      ? await acting([]).call<Ran>("chat.tool", {
        name,
        input: args,
        at: { ...at, callId: id, code: true },
      })
      : {
        output: `Error: run_code can't call "${name}": only tools marked code: true. ` +
          `Call it with ${CALL_TOOL}.`,
      };
    const output = ran.share
      ? `Error: ${inCode("its write needs a yes to share").message}`
      : ran.output;
    calls[slot] = { id, name, input: args, output };
    if (output.startsWith("Error: ")) throw new Error(output.slice("Error: ".length));
    try {
      return JSON.parse(output);
    } catch {
      return output;
    }
  };
  // A call still going when the run ended has no entry.
  const made = () => calls.filter(Boolean);
  try {
    const { result, logs } = await runCode(code, call, { ...CODE_LIMITS, ms }, ctx.signal);
    return { output: JSON.stringify(logs.length ? { result, logs } : { result }), calls: made() };
  } catch (error) {
    return {
      output: `Error: ${error instanceof Error ? error.message : String(error)}`,
      calls: made(),
    };
  }
}

/** Where an agent's turns wait on each other: its thread's, one at a time. */
const laneOf = (t: Pick<Turn, "thread" | "agent">) => `${t.thread}:${t.agent}`;

/** One run of an agent's turn: started by `turn.requested`, or resumed once its calls are answered. */
const turn = async (ctx: Context, event: Event, acting: Acting, agent: Agent) => {
  const t = turnOf(event);
  // A resumed turn is the one that parked: its steps number on.
  const run = t.turn ?? event.id;
  const messages = ctx.db.collection<Message>("message");
  // Over already: answered (a Stop wrote "(stopped)" for it, queued, parked or resuming), or what
  // started it was read by a run before it, which answers it.
  if (await isDone(ctx, t, run, event.at)) return;
  // Woken by what came back of its work (a reply, a job's end): nothing to do once that work was
  // stopped, nor (below) when its prompt doesn't show it.
  if (t.woke && !t.turn && await stoppedSince(ctx, t)) return;

  // A retried or resumed run continues after the steps it committed. Resumed once the questions
  // its step asked were answered, that step's calls that asked run again first (unless a retry
  // finds them run already: their step is written).
  let step = 0;
  let paused: Message | undefined;
  // What came for its agent that this run read beside what started it: its answer answers it all.
  let took: string[] = [];
  if (ctx.retry || t.turn) {
    const mine = await messages.find({ turn: run }, { sort: { at: 1 } });
    // Its steps: what it sent and answered carry its turn too.
    const steps = mine.filter((m) => m.toolCalls !== undefined);
    took = tookBy(steps);
    // Retried while it waits (its last step still owed replies): that wait resumes it.
    if (ctx.retry && (steps.at(-1)?.awaits?.length ?? 0) > 0) return;
    // After its last one's number: an answer it wrote and held back, reading a reply, has one too.
    if (steps.length) step = Number(steps.at(-1)!._id.slice(run.length + 1)) + 1;
    if (t.step && steps.at(-1)?._id === t.step) paused = steps.at(-1);
  }

  // What it is sent is the thread's llm View: its instructions, the
  // conversation, and what contexts add.
  const viewer = { kind: "agent", name: t.agent };
  const current = await ctx.db.collection<Thread>("thread").findOne({ _id: t.thread }) ??
    { _id: t.thread, at: "" };
  const place = placeIn(current);
  // The agent as the turn found it (its sources asked here, as trusted code: the org's version
  // of one of the app's, whoever it's talking with), so the prompt doesn't work it out again as
  // a read for the agent, which reads only what its person does.
  const where = { agent: t.agent, thread: t.thread };
  const [fromSources, notes] = await Promise.all([
    sourcedTools(ctx, where),
    sourcedNotes(ctx, where),
  ]);
  const sourced = Object.entries(fromSources)
    .map(([name, tool]) => ({
      name,
      description: tool.description,
      input: tool.input ?? { type: "object", properties: {} },
    }));
  const composed = await ctx.render("llm.thread", current, {
    viewer,
    hints: { agent, sourced },
  }) as Prompt;
  // The conversation up to here repeats in the next calls: a cache point, before what's new each turn.
  const history = composed.history.map((m, i, all) =>
    i === all.length - 1 ? { ...m, cache: true as const } : m
  );
  // What's new this turn, after it; kept on the turn's first message, to be sent there again.
  let told = composed.turn;
  const shown = new Set(composed.read);
  // One whose prompt doesn't show what woke it (older than the window it's sent: many steps of a
  // run came after it) would tell it nothing either.
  if (t.woke && !t.turn && !ctx.retry && !shown.has(t.woke)) return;
  const messaging = (agent.tools ?? []).includes(SEND);
  const conversation: LlmMessage[] = [
    ...history,
    ...(told.length ? [{ role: "user" as const, text: told.map((c) => c.text).join("\n\n") }] : []),
  ];
  // What waits its turn behind it, taken in before each of its model's calls: what its prompt
  // doesn't show yet, after it. What it took since it last wrote is kept on what it writes next.
  let kept = took.length;
  const news = async (wants: (w: Turn) => boolean = () => true): Promise<LlmMessage[]> => {
    const came = await waiting(ctx, t, took, wants);
    took = [...took, ...came.map((m) => m._id)];
    const unseen = came.filter((m) => !shown.has(m._id));
    return unseen.length ? await ctx.render("llm.news", unseen, { viewer }) as LlmMessage[] : [];
  };
  // Whether it called tools.
  let acted = false;
  // The answer it had written when a reply came: it stands, unless it writes another.
  let written: { text: string; state?: LlmState } | undefined;
  // Many tools: those it uses most as themselves, the rest found and called through two
  // (lib/tool-search.ts). The same list the whole turn.
  const tools = toolsOf(ctx);
  const { toolSearch } = settingsOf(ctx);
  const plan = planTools(
    composed.tools.map((tool) => {
      const made = Object.hasOwn(tools, tool.name) ? tools[tool.name] : fromSources[tool.name];
      return {
        ...tool,
        always: tool.name === SEND || made?.always === true ||
          (toolSearch?.always ?? []).includes(tool.name),
        ...(made?.group ? { group: made.group } : {}),
        ...(made?.annotations ? { annotations: made.annotations } : {}),
        ...(made?.code ? { code: true } : {}),
      };
    }),
    toolSearch?.above ?? 16,
    notes,
    // run_code: on, unless the app or the server's environment (each turn) turns it off; its
    // time, the app's (2 min, within 5 s and 10 min).
    toolSearch?.code !== false && envVar("PAIRZ_RUN_CODE", undefined, { quiet: true }) !== "off" &&
      codeMs(toolSearch?.codeMs),
  );
  const offered = [...plan.offered];
  // Built once a run, as its tools are: the prompt's cache holds the whole turn.
  const instructions = [...composed.system, ...plan.told ?? []].join("\n\n");

  // What it writes shows as it comes: the turn's live document. Offered no tools (or only those
  // called beside an answer, `aside`), every step is an answer: a contact may read its words as
  // they come too.
  const live = liveWriter(
    ctx,
    t,
    run,
    place,
    offered.every((tool) => tools[tool.name]?.aside === true),
  );
  // Asked once a run: a change reaches its next reply, never a step halfway.
  const model = await modelFor(ctx, t.agent, agent, spaceIn(current), t.thread);
  // The chat this conversation belongs to (its own, its notes', a subthread's), worked out once a
  // turn and only when it writes: what it says here brings it back when it's archived.
  let chatOfTurn: Promise<string> | undefined;
  const chatHere = () => chatOfTurn ??= chatOf(ctx.as().db, current);
  // Whom it works for, as they are: what comes back of what it sends works for them again.
  const by = workingFor(ctx.actor);
  const home: Home = { thread: t.thread, trigger: t.trigger, hops: t.hops, ...(by ? { by } : {}) };
  // The calls of the step it waited on that asked, run again first, or told no.
  let again = paused ? await againOf(ctx, paused) : undefined;

  const { maxSteps } = settingsOf(ctx);
  try {
    for (; maxSteps === undefined || step < maxSteps; step++) {
      conversation.push(...await news());
      live.begin(step);
      // The step's plan: the calls that asked, again; else what its model answers, on the record.
      const rerun = again;
      again = undefined;
      const { text, calls, state, stop } = rerun
        ? { text: "", calls: rerun.calls, state: undefined, stop: undefined }
        : await think(
          ctx,
          { run, step, agent: t.agent, thread: t.thread },
          (asked) =>
            stream(asked, {
              model,
              instructions,
              messages: conversation,
              tools: offered,
              // Its usage record says whose turn it was, in which thread and space.
              tags: {
                thread: t.thread,
                agent: t.agent,
                turn: run,
                ...usedAt(place),
              },
            }, live),
        );
      if (!calls.length) {
        // A reply that came as it wrote changes what it has to say: it reads it first. What it's
        // asked meanwhile, it reads next, in a turn of its own: what it wrote is no answer to that.
        const late = await news((w) => !!w.woke || shown.has(cameWith(w)));
        if (late.length) {
          if (text.trim()) {
            written = { text, ...(state ? { state } : {}) };
            conversation.push({ role: "assistant", ...written });
          }
          conversation.push(...late);
          continue;
        }
        await live.settle();
        const said = !text.trim() && written ? written : { text, state };
        // Its answer keeps what it was told, and its state: what it thought goes back with it.
        // And how far it had read the thread: what came after, it reads after this answer.
        return await answer(
          ctx,
          t,
          run,
          said.text,
          {
            told,
            took,
            ...(said.state ? { state: said.state } : {}),
            ...(current.at ? { knew: current.at } : {}),
            // It may end with no words: its model stopped by itself, or it did its work through tools.
            ...(acted || stop === "end" ? { silent: true } : {}),
          },
          current,
          await chatHere(),
        );
      }

      // Ids derive from the run, so a retry rewrites nothing it already committed.
      const id = `${run}:${step}`;
      const at = now(); // The step comes before what it sends.
      // The turn's first message keeps what it was told; each, what it took in before it.
      const since = took.slice(kept);
      const keeps = { ...(told.length ? { told } : {}), ...(since.length ? { took: since } : {}) };
      [told, kept, acted] = [[], took.length, true];
      const chat = await chatHere();
      // What it's about to do shows first: a turn stopped meanwhile keeps it (chat.failed).
      await live.calls(calls.map(({ id, name, input }) => ({ id, name, input })), text);
      // The step's calls run together, each its own call on the record, so a retry finds what
      // each one did whatever order they started in. Their results keep the model's order.
      const ran = await Promise.all(calls.map(async (call, i) => {
        // Where it runs: its id (run again once answered, `<callId>:again`), its turn, its step.
        const where: ToolAt = {
          agent: t.agent,
          thread: t.thread,
          trigger: t.trigger,
          callId: rerun?.ids[i] ?? `${id}:${i}`,
          turn: run,
          hops: t.hops,
          step: id,
          chat,
          ...(place ? { in: place } : {}),
        };
        const told = rerun?.told[i];
        const done: Ran & { calls?: Step[] } = told !== undefined
          ? { output: told }
          : await perform(ctx, acting, call, where, { offered, messaging, plan });
        live.result(call.id, done.output);
        const made: Step = {
          ...call,
          output: done.output,
          ...(done.sent ? { sent: done.sent } : {}),
          ...(done.asked ? { asked: done.asked } : {}),
          ...(done.calls?.length ? { calls: done.calls } : {}),
        };
        return { made, awaits: done.awaits ?? [] };
      }));
      const done = ran.map((r) => r.made);
      conversation.push({
        role: "assistant",
        toolCalls: calls,
        text: text || undefined,
        ...(state ? { state } : {}),
      });
      for (const c of done) {
        // As later turns will see it, through its tool's View.
        conversation.push({ role: "tool", toolCallId: c.id, text: await toolText(ctx, c, viewer) });
      }
      // A result cut this turn can be read on in it: read_tool_result, offered from the next call.
      const reader = tools["read_tool_result"];
      if (
        reader && !offered.some((tool) => tool.name === "read_tool_result") &&
        done.some((c) => cutFile(String(c.output ?? "")) !== undefined)
      ) {
        offered.push({
          name: "read_tool_result",
          description: reader.description,
          input: reader.input ?? { type: "object", properties: {} },
        });
      }
      // And the files its results name, after them, as the views show them.
      const named = done.flatMap((c) => toolFiles(String(c.output ?? "")));
      conversation.push(...filesShown(
        await Promise.all(named.map(async (f) => ({
          ...f,
          data: (await ctx.db.collection<File>("file").findOne({ _id: f.id }))?.data,
        }))),
      ));

      // The replies it waits for, of what it sent and asked: the step keeps them, and parks.
      const awaits = [...new Set(ran.flatMap((r) => r.awaits))];
      await live.settle();
      await ctx.transaction(async (tx) => {
        // What showed live becomes the step.
        await live.done(tx);
        await tx.db.collection("message").insertOne({
          _id: id,
          thread: t.thread,
          ...(place ? { in: place } : {}),
          from: t.agent,
          to: [],
          private: true,
          ...(text ? { text } : {}),
          toolCalls: done,
          ...(state ? { state } : {}),
          ...keeps,
          ...(awaits.length ? { awaits } : {}),
          turn: run,
          at,
        });
      });
      // Requests answered in words, not on their card: nothing waits on them now.
      if (rerun?.withdrawn.length) {
        await ctx.as().db.collection("approval").deleteMany({
          _id: { $in: rerun.withdrawn },
          status: "pending",
        });
      }
      if (!awaits.length) continue;
      // A reply that came before the step was written found nothing to check off: it is now.
      await early(ctx, t.agent, { _id: id, thread: t.thread, at }, awaits, home);
      return;
    }
  } catch (error) {
    // The step as it was, for the turn to keep if it fails for good (chat.failed); stopped, its
    // answer is written already.
    if (!ctx.signal.aborted) await live.flush().catch(() => {});
    throw error;
  }
  throw new Error(`Agent "${t.agent}" did not finish within ${maxSteps} steps`);
};

/**
 * Streams a step's model call: what it writes shows live as it comes; what it
 * answered (its words, its calls, its state, how it stopped and usage) is the step's plan.
 */
async function stream(
  ctx: Context,
  request: Record<string, unknown>,
  live: LiveWriter,
): Promise<Plan> {
  let text = "";
  let state: LlmState | undefined;
  let usage: Record<string, unknown> | undefined;
  let stop: StopReason | undefined;
  const calls: ToolCall[] = [];
  for await (const chunk of await ctx.call<AsyncIterable<LlmChunk>>("llm.stream", request)) {
    // Its computer is waking (a person's plan on a cloud computer): said until whatever comes next.
    if (chunk.type === "waking") live.waking(chunk);
    else live.awake();
    if (chunk.type === "text") {
      text += chunk.text;
      live.text(chunk.text);
    } else if (chunk.type === "tool_call") calls.push(chunk.call);
    else if (chunk.type === "state") state = chunk.state;
    else if (chunk.type === "stop") stop = chunk.reason;
    else if (chunk.type === "usage") {
      const { type: _, ...used } = chunk;
      usage = used;
    } else if (chunk.type === "retry") {
      // The call broke: the step starts over once it's tried again; meanwhile its live text says so.
      text = "";
      calls.length = 0;
      state = undefined;
      usage = undefined;
      live.retry(chunk);
    }
  }
  return {
    text,
    calls,
    ...(state ? { state } : {}),
    ...(stop ? { stop } : {}),
    ...(usage ? { usage } : {}),
  };
}

/**
 * What came for its agent here while its run works, but what it took already (`took`): each message
 * waits, in a turn of its own behind the run (asked of the owner, so nothing is read when nothing
 * came). Taken in by the run, which answers whoever sent it too, that turn has nothing left to do.
 *
 * Not what another run took before; nor work for someone else, or let otherwise (`sameWork`): the
 * run would do it with what's another's; nor what's answered elsewhere (handed over from another
 * space), or goes on with something asked by someone this run doesn't answer.
 */
async function waiting(
  ctx: Context,
  t: Turn,
  took: string[],
  wants: (w: Turn) => boolean,
): Promise<Message[]> {
  const queued = await ctx.queued({ processor: "chat.turn", key: laneOf(t) });
  const turns = queued.flatMap(({ data, actor }) => {
    const w = data as unknown as Turn;
    return !w.turn && !took.includes(cameWith(w)) && wants(w) &&
        sameWork(w.by ?? actor, ctx.actor)
      ? [w]
      : [];
  });
  if (!turns.length) return [];
  const messages = ctx.db.collection<Message>("message");
  const ids = turns.flatMap((w) => [w.trigger, cameWith(w)]);
  const [found, before] = await Promise.all([
    messages.find({ _id: { $in: [t.trigger, ...took, ...ids] } }, { sort: { at: 1 } }),
    messages.find({ thread: t.thread, from: t.agent, took: { $in: ids } }),
  ]);
  const taken = new Set(tookBy(before));
  const mine = found.filter((m) => m._id === t.trigger || took.includes(m._id));
  const asked = (w: Turn) => {
    const of = found.find((m) => m._id === w.trigger);
    return w.woke
      ? w.woke === w.trigger || mine.some((m) => m._id === w.trigger || m.from === of?.from)
      : !!of && !of.back && !mine.some((m) => m.back);
  };
  const came = new Set(turns.filter(asked).map(cameWith));
  return found.filter((m) => came.has(m._id) && !taken.has(m._id));
}

/**
 * A resumed run's first step, when the step it waited on asked (`asked`): each
 * call that asked runs again, with the same input, as `<callId>:again`, on a
 * yes (its request allowed: the grant the yes made lets it) or any answer to a
 * plain question; on a no, or a reply typed to its card that isn't a yes, it
 * doesn't, and is told so (a request answered so goes, once the step is
 * written: a retry finds it as it was). Nothing of the paused step is
 * rewritten: this is a step of its own, after the answers.
 */
async function againOf(ctx: Context, paused: Message): Promise<Again | undefined> {
  const asked = ((paused.toolCalls ?? []) as Step[]).filter((c) => c.asked);
  if (!asked.length) return undefined;
  const ids = asked.map((c) => c.asked!.replace(/:question$/, ""));
  const system = ctx.as().db;
  const requests = await system.collection<Approval>("approval").find({ call: { $in: ids } });
  const of = asked.map((c) => requests.find((r) => r.question === c.asked));
  // Answered with words, not on the card: who said what.
  const typed = of.filter((r): r is Approval => r?.status === "pending");
  const replies = typed.length
    ? await system.collection<Message>("message").find(
      { replyTo: { $in: typed.map((r) => r.question!) } },
      { sort: { at: 1 } },
    )
    : [];
  const refused = of.filter((r): r is Approval => !!r && r.status !== "allowed");
  const names = refused.length
    ? await namesFor(ctx, [...refused.map((r) => r.owner), ...replies.map((r) => r.from)])
    : {};
  return {
    calls: asked.map(({ id, name, input }) => ({ id: `${id}:again`, name, input })),
    ids: ids.map((id) => `${id}:again`),
    withdrawn: typed.map((r) => r._id),
    told: of.map((r) => {
      if (!r || r.status === "allowed") return undefined;
      // Every request asked in a turn says it (the older ones were given theirs on the upgrade).
      const doing = r.doing!;
      if (r.status === "denied") {
        return `No: ${nameOf(r.owner, names)} said no to ${doing}: ${r.detail}`;
      }
      const reply = replies.find((m) => m.replyTo === r.question);
      return `Not run: ${nameOf(reply?.from ?? r.owner, names)} answered "${reply?.text ?? ""}", ` +
        `without allowing you to ${doing}: ${r.detail}`;
    }),
  };
}

/**
 * The calls a resumed run takes again first (`calls`, each its id `<id>:again`), as which call
 * each runs (`ids`), and, for those that don't run, what they say instead (`told`); the requests
 * answered in words go once that step is written (`withdrawn`).
 */
type Again = {
  calls: ToolCall[];
  ids: string[];
  told: (string | undefined)[];
  withdrawn: string[];
};
