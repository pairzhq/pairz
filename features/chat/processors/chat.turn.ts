/** An agent's turn: model calls and tool steps until it answers, or waits for replies. */
import {
  type Context,
  defineProcessor,
  type Event,
  personOf,
  principalOf,
} from "../../../runtime/mod.ts";
import type { LlmChunk, LlmMessage, LlmState, ModelRef, ToolCall } from "../../models/contract.ts";
import type { Intent, Question } from "../collections/intent.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import type { Posted } from "../actions/chat.post.ts";
import { asAgent, spaceOf } from "../lib/acting.ts";
import {
  type AgentModel,
  agentsNamed,
  modelOf,
  NO_ANSWER,
  now,
  SEND,
  turnOf,
} from "../lib/agents.ts";
import { ask } from "../lib/asks.ts";
import { awaitOf, checkOff, type Home, owedBy, owedOf } from "../lib/awaits.ts";
import { answer } from "../lib/delivery.ts";
import { liveWriter } from "../lib/live.ts";
import { originOf, workingFor } from "../lib/origin.ts";
import { previewOf, type Refused, refusedShare, shareAsk } from "../lib/share.ts";
import { audience } from "../../spaces/contract.ts";
import { chatOf } from "../lib/chat-of.ts";
import { runTool, sourcedTools, type ToolAt, toolsOf, toolText } from "../lib/tools.ts";
import { cutFile, filesShown, toolFiles } from "../lib/kept.ts";
import type { File } from "../collections/file.ts";
import {
  type Agent,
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
  key: (event) => `${turnOf(event).thread}:${turnOf(event).agent}`,
  run: async (ctx, event) => {
    const { agent, thread, by } = turnOf(event);
    // Whom it works for: who set it going, or, woken by a reply, the person it worked for. Only
    // the system says that (a call's wake, a parked turn's resume): a `by` anyone else emits is
    // ignored, so nobody's emit makes an agent work as someone else.
    const told = !ctx.actor || ctx.actor.kind === "system";
    const same = by && ctx.actor?.kind === by.kind && ctx.actor?.id === by.id;
    const actor = by && told && !same ? by : ctx.actor;
    // Only someone's turn needs to know where it works.
    const where = principalOf(actor) ? await spaceOf(ctx, thread) : undefined;
    const acting: Acting = (approved) => asAgent(ctx, agent, thread, where, approved, actor);
    return await turn(acting(), event, acting);
  },
});

/**
 * A call that may be a share (somewhere not everyone could see all this work
 * may read): `attempt` tries it with the places its person said yes to, and
 * says which place it waits on (`share`), if any. That asks the person the
 * agent works for, as anything else is asked (lib/share.ts): it's told
 * what it waits for, or, once they said yes (now, or before: in this
 * conversation, for its routine), it's tried again with that place approved.
 * A contact's turn has nobody to ask: what it was refused is what it reads.
 */
async function sharing<R extends { output: string; share?: Refused }>(
  ctx: Context,
  acting: Acting,
  input: unknown,
  at: ToolAt,
  attempt: (approved: string[]) => Promise<R>,
): Promise<R | { output: string }> {
  const approved: string[] = [];
  let tried = await attempt(approved);
  const person = personOf(ctx.actor);
  for (let places = 0; person && tried.share && places < 8; places++) {
    const refused: Refused = tried.share;
    if (approved.includes(refused.to)) break;
    // Who'd see it there, and what it would say (its refusal's words, else the call's own).
    const preview = refused.preview ?? previewOf(input);
    const share = { ...await audience(ctx, refused.to), ...(preview ? { preview } : {}) };
    const asking = { ...acting(approved), ...at } as ToolContext;
    const said = await ask(
      asking,
      shareAsk(share, { person, ...at, in: ctx.in, origin: originOf(ctx.actor) }),
    );
    if (said !== true) return { output: said };
    approved.push(refused.to);
    tried = await attempt([...approved]);
  }
  return tried;
}

/**
 * Runs one of a step's tool calls, as chat's runner does, in its own branch
 * (`key`): a write its tool makes that's refused as a share (`needs_approval`)
 * waits on its person's yes, and runs again with that place approved.
 */
async function runCall(
  ctx: Context,
  acting: Acting,
  key: string,
  call: { name: string; input: unknown },
  at: ToolAt,
): Promise<string> {
  const ran = await sharing(ctx, acting, call.input, at, async (approved) => {
    const ran = await runTool(acting(approved).branch(key), call.name, call.input, at);
    const share = refusedShare(ran.error);
    return share ? { ...ran, share } : ran;
  });
  return ran.output;
}

/** One run of an agent's turn: started by `turn.requested`, or resumed once its calls are answered. */
const turn = async (ctx: Context, event: Event, acting: Acting) => {
  const t = turnOf(event);
  // A resumed turn is the one that parked: its steps number on.
  const run = t.turn ?? event.id;
  // What it is: the app's, or one people made that works where this thread is.
  const agent = (await agentsNamed(ctx, [t.agent]))[t.agent];
  if (!agent) throw new Error(`No agent "${t.agent}" works here`);
  const messages = ctx.db.collection<Message>("message");
  const intents = ctx.db.collection<Intent>("intent");
  // Over already: answered (a Stop wrote "(stopped)" for it, queued, parked or resuming). Nothing
  // it would do now is wanted.
  if (await messages.findOne({ _id: `${run}:reply` })) return;
  // A notification's turn (what its run sent came back while it didn't wait): nothing left to
  // tell when a turn of its agent here read that reply since it came.
  if (t.notified && !t.turn && !ctx.retry && await read(ctx, t)) return;

  // A retried run continues after the steps it committed, if it didn't finish,
  // and goes on with the step it was taking if that step's calls were written.
  let step = 0;
  let open: Intent | null = null;
  if (ctx.retry || t.turn) {
    const [mine, taking] = await Promise.all([
      messages.find({ turn: run }, { sort: { at: 1 } }),
      intents.findOne({ _id: run }),
    ]);
    // Its steps: what it sent and answered carry its turn too.
    const steps = mine.filter((m) => m.toolCalls !== undefined);
    // Retried while it waits (its last step still owed replies): that wait resumes it.
    if (ctx.retry && (steps.at(-1)?.awaits?.length ?? 0) > 0) return;
    step = steps.length;
    if (taking?.step === step) open = taking;
  }
  // Resumed once the questions its tools asked were answered: the calls that asked run again
  // first, as themselves, in a step of their own after the answers.
  let fresh = false;
  if (t.turn && t.step && !open) {
    open = await again(ctx, t, run, step);
    fresh = !!open;
  }

  // What it is sent is the thread's llm View: its instructions, the
  // conversation, and what contexts add.
  const viewer = { kind: "agent", name: t.agent };
  const current = await ctx.db.collection<Thread>("thread").findOne({ _id: t.thread }) ??
    { _id: t.thread, at: "" };
  // A person's messages in a row are answered together, by the turn that read
  // them: a later one's own turn, with nothing of it written yet, has nothing to add.
  if (
    event.type === "turn.requested" && t.hops === 0 && step === 0 && !open &&
    current.latest !== t.trigger && await answered(ctx, t)
  ) return;
  // The agent as the turn found it (its sources asked here, as trusted code: the org's version
  // of one of the app's, whoever it's talking with), so the prompt doesn't work it out again as
  // a read for the agent, which reads only what its person does.
  const sourced = Object.entries(await sourcedTools(ctx, { agent: t.agent, thread: t.thread }))
    .map(([name, tool]) => ({
      name,
      description: tool.description,
      input: tool.input ?? { type: "object", properties: {} },
    }));
  const composed = await ctx.render("llm.thread", current, {
    viewer,
    hints: { agent, sourced },
  }) as Prompt;
  const instructions = composed.system.join("\n\n");
  // The conversation up to here repeats in the next calls: a cache point, before what's new each turn.
  const history = composed.history.map((m, i, all) =>
    i === all.length - 1 ? { ...m, cache: true as const } : m
  );
  // What's new this turn, after it; kept on the turn's first message, to be sent there again.
  const told = composed.turn;
  // The replies to it it reads, kept on its first message too (see `read`).
  const took = composed.took ?? [];
  const conversation: LlmMessage[] = [
    ...history,
    ...(told.length ? [{ role: "user" as const, text: told.map((c) => c.text).join("\n\n") }] : []),
  ];
  const first = step;
  const offered = [...composed.tools];
  const messaging = (agent.tools ?? []).includes(SEND);

  // What it writes shows as it comes: the turn's live document. Offered no tools (or only those
  // called beside an answer, `aside`), every step is an answer: a contact may read its words as
  // they come too.
  const tools = toolsOf(ctx);
  const live = liveWriter(
    ctx,
    t,
    run,
    current.in,
    offered.every((tool) => tools[tool.name]?.aside === true),
  );
  // Asked once a run: a change reaches its next reply, never a step halfway.
  const model = await modelFor(ctx, t.agent, agent, current.in, t.thread);
  // The chat this conversation belongs to (its own, its notes', a subthread's), worked out once a
  // turn and only when it writes: what it says here brings it back when it's archived.
  let chatOfTurn: Promise<string> | undefined;
  const chatHere = () => chatOfTurn ??= chatOf(ctx.as().db, current);
  // Whom it works for, as they are: what comes back of what it sends works for them again.
  const by = workingFor(ctx.actor);
  const home: Home = { thread: t.thread, trigger: t.trigger, hops: t.hops, ...(by ? { by } : {}) };

  const { maxSteps } = settingsOf(ctx);
  for (; maxSteps === undefined || step < maxSteps; step++) {
    live.begin();
    let text = "";
    let state: LlmState | undefined;
    const calls: ToolCall[] = [];
    // A step whose calls were written goes on with them: its model isn't asked again.
    const resumed = open;
    open = null;
    const ask = (input: Record<string, unknown>) =>
      resumed ? replay(resumed) : ctx.call<AsyncIterable<LlmChunk>>("llm.stream", input);
    for await (
      const chunk of await ask({
        model,
        instructions,
        messages: conversation,
        tools: offered,
        // Its usage record says whose turn it was, in which thread and space.
        tags: {
          thread: t.thread,
          agent: t.agent,
          turn: run,
          ...(current.in ? { space: current.in } : {}),
        },
      })
    ) {
      // Its computer is waking (a person's plan on a cloud computer): said until whatever comes next.
      if (chunk.type === "waking") live.waking(chunk);
      else live.awake();
      if (chunk.type === "text") {
        text += chunk.text;
        live.text(chunk.text);
      } else if (chunk.type === "tool_call") calls.push(chunk.call);
      else if (chunk.type === "state") state = chunk.state;
      else if (chunk.type === "retry") {
        // The call broke: the step starts over once it's tried again; meanwhile its live text says so.
        text = "";
        calls.length = 0;
        state = undefined;
        live.retry(chunk);
      }
    }
    if (!calls.length) {
      await live.settle();
      // Its answer keeps what it was told, and its state: what it thought goes back with it.
      // And how far it had read the thread: what came after, it reads after this answer.
      return await answer(
        ctx,
        t,
        run,
        text,
        {
          ...(step === first ? { told, took } : {}),
          ...(state ? { state } : {}),
          ...(current.at ? { knew: current.at } : {}),
          // Steps before this one called tools: done through them, an empty answer isn't a failure.
          ...(step > first ? { acted: true } : {}),
        },
        current,
        await chatHere(),
      );
    }

    // Ids derive from the run, so a retry rewrites nothing it already committed.
    const id = `${run}:${step}`;
    const at = resumed?.at ?? now(); // The step comes before what it sends.
    // The turn's first message keeps what it was told, and the replies it read.
    const kept = step === first
      ? { ...(told.length ? { told } : {}), ...(took.length ? { took } : {}) }
      : {};
    // What it sends, as `chat.post` takes it: from this step of this run, at home.
    const from = {
      run,
      step: id,
      agent: t.agent,
      thread: t.thread,
      ...(current.in ? { in: current.in } : {}),
      trigger: t.trigger,
      hops: t.hops,
      ...(by ? { by } : {}),
      chat: await chatHere(),
    };
    // Before any of its calls runs, the step is written, so a retry runs these
    // same calls rather than ask again. Messages need none: they go with the step.
    const intended = !!resumed || calls.some((call) => !(messaging && call.name === SEND));
    if (intended && !resumed) {
      await intents.replaceOne({ _id: run }, {
        thread: t.thread,
        agent: t.agent,
        step,
        ...(text ? { text } : {}),
        ...(state ? { state } : {}),
        ...kept,
        calls,
        outputs: {},
        at,
      }, { upsert: true });
    }
    // The step's calls run together, each in a branch of its own, so a retry
    // finds what each one called whatever order they started in. Their
    // results keep the model's order.
    // What its calls ask as they run (a person's yes), each its own question: those of a call
    // that returned before a retry are on its intent.
    const asks: Record<number, Question> = { ...resumed?.asks };
    const questionOf = (i: number) => `${id}:${i}:question`;
    const ran = await Promise.all(calls.map(async (call, i) => {
      live.call({ id: call.id, name: call.name, input: call.input });
      let output: string;
      let posted: Posted | undefined;
      const returned = resumed?.outputs[i];
      // A call run again once its question was answered: as itself, told the answer.
      const answering = resumed?.again?.[i];
      // Where it runs, and how it asks its person (a yes it can't go on without).
      const at = async (): Promise<ToolAt> => ({
        agent: t.agent,
        thread: t.thread,
        trigger: t.trigger,
        callId: answering?.call ?? `${id}:${i}`,
        turn: run,
        hops: t.hops,
        // Only a call that was written and never returned may have run already.
        retry: !!resumed && !(fresh && answering),
        ask: (question) => {
          asks[i] = { to: question.to, text: question.text };
          return questionOf(i);
        },
        ...(answering ? { answer: await answerTo(ctx, answering.question) } : {}),
      });
      if (messaging && call.name === SEND) {
        // Sent elsewhere, beyond what this work's bound shows there, it waits on its person's yes.
        const sent = await sharing(
          ctx,
          acting,
          call.input,
          await at(),
          (approved) =>
            acting(approved).call<Posted>("chat.post", {
              ...from,
              index: i,
              message: call.input as Record<string, unknown>,
              ...(approved.length ? { approved } : {}),
            }),
        );
        posted = sent as Posted;
        output = sent.output;
      } else if (returned !== undefined) {
        // It returned before the retry: it doesn't run again.
        output = returned;
      } else {
        // Only a tool offered to it here; each in a branch of its own, as chat's runner runs them.
        output = offered.some((tool) => tool.name === call.name)
          ? await runCall(ctx, acting, `${step}.${i}`, call, await at())
          : `Error: Unknown tool "${call.name}"`;
        // What it returned (and asked) is on record at once: a retry won't run it again. If
        // that write fails, a retry runs it again, as itself.
        await intents.updateOne({ _id: run }, {
          $set: { [`outputs.${i}`]: output, ...(asks[i] ? { [`asks.${i}`]: asks[i] } : {}) },
        }).catch(() => {});
      }
      live.result(call.id, output);
      const made: Step = {
        ...call,
        output,
        ...(posted?.message ? { sent: posted.message } : {}),
        ...(asks[i] ? { asked: questionOf(i) } : {}),
      };
      return { made, awaits: posted?.awaits ?? [] };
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

    // What its tools asked: each the agent's question to whom it asks, sent before the step that
    // waits for its answer.
    const questions = await Promise.all(
      Object.entries(asks).map(([i, question]) =>
        ctx.call<Posted>("chat.post", { ...from, index: Number(i), question })
      ),
    );
    // The replies it waits for, of what it sent and asked: the step keeps them, and parks.
    const awaits = [...ran, ...questions].flatMap((r) => r.awaits ?? []);
    await live.settle();
    await ctx.transaction(async (tx) => {
      // What showed live becomes the step, and so does what was written of it.
      await live.done(tx);
      if (intended) await tx.db.collection("intent").deleteOne({ _id: run }, NO_ANSWER);
      await tx.db.collection("message").insertOne({
        _id: id,
        thread: t.thread,
        ...(current.in ? { in: current.in } : {}),
        from: t.agent,
        to: [],
        private: true,
        ...(text ? { text } : {}),
        toolCalls: done,
        ...(state ? { state } : {}),
        ...kept,
        ...(awaits.length ? { awaits } : {}),
        turn: run,
        at,
      });
    });
    if (!awaits.length) continue;
    // A reply that came before the step was written found nothing to check off: it is now.
    await early(ctx, t.agent, id, awaits, home);
    return;
  }
  throw new Error(`Agent "${t.agent}" did not finish within ${maxSteps} steps`);
};

/**
 * Whether the person's message that started a turn is answered already: its
 * agent's latest answer here had read it (`knew`), and went to them.
 */
async function answered(ctx: Context, t: Turn): Promise<boolean> {
  const messages = ctx.db.collection<Message>("message");
  const [trigger, [latest]] = await Promise.all([
    messages.findOne({ _id: t.trigger }),
    messages.find(
      { thread: t.thread, from: t.agent, knew: { $exists: true } },
      { sort: { at: -1 }, limit: 1 },
    ),
  ]);
  return !!trigger && !!latest?.knew && latest.knew >= trigger.at &&
    latest.to.includes(trigger.from);
}

/**
 * Whether a turn of its agent here read the reply a notification's turn is for, since it came
 * (`took`, on the first message a turn writes as it starts or resumes): then it has nothing left
 * to tell. Found by thread and time, among the agent's messages here since the reply.
 */
async function read(ctx: Context, t: Turn): Promise<boolean> {
  const [taken] = await ctx.db.collection<Message>("message").find(
    { thread: t.thread, at: { $gte: t.notified! }, from: t.agent, took: t.trigger },
    { limit: 1 },
  );
  return !!taken;
}

/**
 * The replies to what a step sent and asked that came before it was written (they found no
 * step to check off, see `chat.reply`), checked off now: if they were all, its run resumes.
 */
async function early(ctx: Context, agent: string, step: string, awaits: string[], home: Home) {
  const system = ctx.as();
  const sent = [...new Set(awaits.map((entry) => entry.slice(0, entry.indexOf("\n"))))];
  const replies = await system.db.collection<Message>("message").find({ replyTo: { $in: sent } });
  const came = replies.flatMap((reply) => {
    if (reply.private || !reply.to.includes(agent)) return [];
    const to = awaits.filter((entry) => entry.startsWith(`${reply.replyTo}\n`)).map(owedBy);
    const owed = owedOf({ to }, reply);
    return owed ? [awaitOf(reply.replyTo!, owed)] : [];
  });
  if (came.length) await checkOff(system, step, [...new Set(came)], home);
}

/**
 * The step a turn resumes with once the questions its tools asked were
 * answered: each call that asked, run again as itself (its own `callId`),
 * after the answers; nothing of the paused step is rewritten. None when the
 * step asked nothing.
 */
async function again(
  ctx: Context,
  t: Turn,
  run: string,
  step: number,
): Promise<Intent | null> {
  const paused = await ctx.db.collection<Message>("message").findOne({ _id: t.step });
  const asked = ((paused?.toolCalls ?? []) as Step[]).flatMap((c, i) =>
    c.asked ? [{ ...c, call: `${t.step}:${i}` }] : []
  );
  if (!asked.length) return null;
  const intent: Intent = {
    thread: t.thread,
    agent: t.agent,
    step,
    calls: asked.map(({ id, name, input }) => ({ id: `${id}:answered`, name, input })),
    outputs: {},
    again: Object.fromEntries(asked.map((c, i) => [i, { call: c.call, question: c.asked! }])),
    at: now(),
  };
  await ctx.db.collection("intent").replaceOne({ _id: run }, intent, { upsert: true });
  return intent;
}

/** The answer to a question a tool asked: who answered, and what they said. */
async function answerTo(ctx: Context, question: string) {
  const [reply] = await ctx.db.collection<Message>("message").find(
    { replyTo: question },
    { sort: { at: 1 }, limit: 1 },
  );
  return { from: reply?.from ?? "", text: reply?.text ?? "" };
}

/** What a written step's model said, said again: what it wrote, its state and its calls. */
async function* replay(intent: Intent): AsyncIterable<LlmChunk> {
  if (intent.text) yield { type: "text", text: intent.text };
  if (intent.state) yield { type: "state", state: intent.state };
  for (const call of intent.calls) yield { type: "tool_call", call };
}
