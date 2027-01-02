/**
 * Asking a person before an agent's work goes on: one way for every kind of
 * ask (a computer's command, a share into a space not everyone of the
 * agent's own sees). The feature that asks says whom (`owner`), about what
 * (`work`, `on`, `detail`), in its words, and which answers it takes
 * (`answers`); chat keeps what was asked (`approval`) and what was let
 * (`grant`), puts the question to the person in the conversation (`question`:
 * a message `chat.post` sends, which the turn waits on), and its turn goes on
 * once they answer.
 *
 * - **Let already.** A yes in this conversation, always, for what set the
 *   work going (a routine, at its version), or once for this very thing,
 *   lets it go without asking. A yes once is used up by what it let: asked
 *   in a turn, it's the asking call's, and only that call's run again
 *   (`<callId>:again`) takes it; two calls asking the same thing are two
 *   yeses. That run cut short and run again as itself (`retry`) still has it.
 * - **Asked in a turn.** The call asks its person (a question to `for`, its
 *   own request, by its `callId`) and the turn waits for the answer. On a
 *   yes, the turn runs the call again (`<callId>:again`), which the yes now
 *   lets; on a no, or a reply that isn't a yes, it doesn't run, and the
 *   agent is told so (chat.turn, from what the request keeps: `doing`).
 * - **Asked by a run with no agent** (a tool a routine calls itself, `run`):
 *   the same, without a turn or a question: the request says which run it is,
 *   and the answer is an event (`approval.answered`) that whoever runs it goes
 *   on from. It takes a yes this once or for the routine: there's no agent to
 *   let more of.
 * - **Asked elsewhere** (a model outside, over MCP): it says what it waits
 *   for, one request for the same thing however often it's asked.
 */
import { type Actor, type Context, ledBy, principalOf } from "../../../runtime/mod.ts";
import { nameOf, namesFor, outsideOf } from "../../spaces/contract.ts";
import type { Answer, Approval } from "../collections/approval.ts";
import type { Grant } from "../collections/grant.ts";
import type { Posted } from "../actions/chat.post.ts";
import { placeOfThread } from "./acting.ts";
import { type Origin, originKey, originOf } from "./origin.ts";
import type { ToolContext } from "./types.ts";

/** What a feature asks about: the approval as it's kept, but its state; and its own fields too. */
export type Asking =
  & Pick<Approval, "owner" | "for" | "agent" | "thread" | "work" | "on" | "detail" | "answers">
  & Partial<Pick<Approval, "in" | "text" | "covers" | "name" | "people" | "preview">>;

export type Ask = Asking & {
  /** What a yes lets, as a refusal says it to the agent: "run this on their computer". */
  doing: string;
  /** The agent's question to its person, in its own words: "May I run this on your computer?". */
  question: string;
};

/**
 * What each answer says, on the person's card and in the conversation as
 * theirs (`origin` names what set the work going: "Yes, for this routine").
 */
export const SAID: Record<Answer, string> = {
  once: "Yes, this once",
  thread: "Yes, for this conversation",
  origin: "Yes, for this routine",
  always: "Yes, always",
  deny: "No",
  here: "Post here",
  me: "Send it to me only",
};

/** An answer, as it's said for this ask. */
export const said = (answer: Answer, asked: Pick<Approval, "origin">): string =>
  answer === "origin" && asked.origin ? `Yes, for this ${asked.origin.kind}` : SAID[answer];

/** The answers an ask takes, in words, for an agent told to wait: "yes once, …, or no". */
function inWords(answers: Answer[], origin?: Origin): string {
  const yes = answers.filter((a) => a !== "deny");
  if (yes.length === 1 && yes[0] === "once") return "yes or no";
  const words = answers.map((a) =>
    ({
      once: "yes once",
      thread: "for this conversation",
      origin: `for this ${origin?.kind ?? "routine"}`,
      always: "always",
      deny: "no",
      here: "post it here",
      me: "send it to them only",
    })[a]
  );
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")}, or ${words.at(-1)}`;
}

/** What `askPerson` is asked about: the rest is whose work it is, and where. */
export type PersonAsk =
  & Omit<Ask, "owner" | "for" | "agent" | "thread" | "in" | "answers">
  & Partial<Pick<Ask, "answers">>;

/** `ask`, of the person the agent works for: yes this once or no, unless it takes other answers. */
export const askPerson = <A extends PersonAsk>(
  ctx: ToolContext,
  person: string,
  asked: A,
): Promise<true | string> =>
  ask(ctx, {
    owner: person,
    for: person,
    agent: ctx.agent,
    thread: ctx.thread,
    ...(ctx.in ? { in: ctx.in } : {}),
    answers: ["once", "deny"],
    ...asked,
  });

/**
 * True: go ahead. A string: what the agent is told instead. In an agent's
 * turn (`ask`), a call that needs a yes asks its person (a question to `for`,
 * its own request, by its `callId`) and the turn waits for the answer; run
 * again once answered, it goes ahead if this call was let, or says no. A run
 * with no agent (`run`) waits the same way. Elsewhere (a model outside), it
 * says what it waits for: one request for the same thing, however often it's
 * asked.
 */
export async function ask<A extends Ask>(ctx: Asker, given: A): Promise<true | string> {
  const origin = originOf(ctx.actor);
  // A run with no agent: it's the routine that asks, by its key (never its name, which could be
  // an agent's), and a yes is for this once or for it.
  const run = !inTurn(ctx) && ctx.run && ctx.callId && origin
    ? { id: ctx.run, callId: ctx.callId }
    : undefined;
  const lasting = given.answers.some((answer) => answer !== "once" && answer !== "deny");
  const a: A = run
    ? {
      ...given,
      agent: originKey(origin!),
      answers: ["once", ...(lasting ? ["origin"] : []), "deny"],
    }
    : given;
  const { doing, question: words, ...asking } = a;
  const system = ctx.as();
  const grants = system.db.collection<Grant>("grant");
  const approvals = system.db.collection<Omit<Approval, "_id">>("approval");
  const turn = inTurn(ctx) ? ctx : undefined;
  /** The call that waits for the answer: a turn's, or a run's. */
  const call = turn ?? run;
  const scope = { owner: a.owner, on: a.on, agent: a.agent, work: a.work };
  // This call's own request about this, still waiting (a retried call asking again): asked
  // already. A call may ask about more than one thing (a share to two places): each is its own.
  const mine = call
    ? await approvals.findOne({ call: call.callId, on: a.on, work: a.work, status: "pending" })
    : null;
  const only = a.answers.every((answer) => answer === "once" || answer === "deny");
  // A yes once, in a turn or a run: the one its own call asked for, taken by its run again.
  // Elsewhere (a model outside), one no call asked for.
  const asker = call && ranAgain(call) ? call.callId.slice(0, -":again".length) : undefined;
  const once = call
    ? asker ? [{ once: a.detail, thread: a.thread, call: asker }] : []
    : [{ once: a.detail, thread: a.thread, call: { $exists: false } }];
  const lets = only ? once : [
    ...(a.answers.includes("always")
      ? [{ thread: { $exists: false }, once: { $exists: false }, origin: { $exists: false } }]
      : []),
    ...(run ? [] : [{ thread: a.thread, once: { $exists: false } }]),
    ...once,
    ...(origin ? [{ origin: originKey(origin), rev: origin.rev }] : []),
  ];
  const found = mine || !lets.length ? null : await grants.findOne({ ...scope, $or: lets });
  // A yes once lets what takes it: used meanwhile, it lets nothing more.
  if (
    found &&
    (found.once === undefined || (await grants.deleteOne({ _id: found._id })).deletedCount === 1)
  ) return true;
  // Its yes once was used up by this same run, cut short since: it's still that call's.
  if (
    asker && turn?.retry && await approvals.findOne({
      call: asker,
      on: a.on,
      work: a.work,
      detail: a.detail,
      status: "allowed",
    })
  ) return true;
  // In run_code's code, nothing waits: it fails here, before anything is done or asked.
  if (ctx.code) throw inCode(`it needs a yes to ${doing}`);
  // People by name.
  const names = await namesFor(ctx, [a.owner, a.for]);
  const owner = nameOf(a.owner, names);
  // What it waits for, with what set it going (a routine), what led to it and what it's held to (an
  // agent from outside behind it): its answer goes on as part of that run;
  // and whether it's for staff, so it goes on as theirs (see `told`). What a yes lets, in the
  // agent's words: what it's told when the answer isn't one.
  const staff = principalOf(ctx.actor)?.staff === true;
  const outside = outsideOf(ctx.actor);
  const kept = {
    ...asking,
    doing,
    ...(origin ? { origin } : {}),
    ...ledBy(ctx.actor),
    ...(outside ? { outside } : {}),
    ...(staff ? { staff } : {}),
  };
  if (call) {
    // A turn asks as itself: what it asks, the person sees as the agent's question, and answers on
    // its card; the turn waits for that answer, then runs this call again. A run just waits.
    const asked = run
      ? { run: run.id }
      : { question: await question(ctx, { to: a.for, text: words }) };
    if (!mine) {
      await approvals.insertOne({
        ...kept,
        call: call.callId,
        ...asked,
        status: "pending",
        at: new Date().toISOString(),
      });
    }
    // A question on their card, not a refusal: it goes on once they answer.
    return `Waiting for ${owner}'s yes to ${doing}: ${a.detail}` +
      (run
        ? ""
        : "\nIt's a question on a card in this conversation: you go on once it's answered.");
  }
  const waiting = await approvals.findOne({
    ...scope,
    thread: a.thread,
    detail: a.detail,
    status: "pending",
  });
  if (!waiting) {
    await approvals.insertOne({ ...kept, status: "pending", at: new Date().toISOString() });
  }
  return `Waiting for ${owner}'s yes to ${doing}: ${a.detail}\n` +
    `${a.owner === a.for ? "They see" : `${owner}, who answers for it, sees`} your ` +
    `request where they talk with you, and answers there (${inWords(a.answers, origin)}). ` +
    "Tell them what you want to do and why, then wait: don't try again until it's answered.";
}

/** Why a call from `run_code`'s code can't go on (`why`): public, so its agent reads it. */
export const inCode = (why: string): Error =>
  Object.assign(
    new Error(
      `This can't run inside run_code: ${why}, and run_code waits for nobody. ` +
        "Call it with call_tool instead.",
    ),
    { public: true as const, code: "in_code" },
  );

/** Who asks: a call's context, in an agent's turn (`ToolContext`), or code elsewhere. */
type Asker = Context & Partial<Omit<ToolContext, keyof Context>>;

/** Whether a call asks in an agent's turn, which waits for the answer: its run's step and chat. */
const inTurn = (ctx: Asker): ctx is ToolContext & Required<Pick<ToolContext, "turn" | "step">> =>
  !!ctx.turn && !!ctx.step && !!ctx.chat && !!ctx.callId;

/**
 * Asks a person (`to`) something a call can't go on without, in its agent's turn: the agent's
 * message to them (`chat.post`), which the turn waits on with the rest of its step. Once they
 * answer, the turn runs the call again, with the same input, as `<callId>:again`, before its
 * model goes on: what it returns then is what the agent reads. The question's id (asked again
 * in the same call, the same question); none where no turn waits (a model outside, over MCP):
 * there, a tool says in its output what it waits for.
 */
export async function question(
  ctx: Asker,
  q: { to: string; text: string },
): Promise<string | undefined> {
  if (ctx.code) throw inCode("it asks its person something");
  if (!inTurn(ctx)) return undefined;
  const posted = await ctx.call<Posted>("chat.post", {
    run: ctx.turn,
    step: ctx.step,
    agent: ctx.agent,
    thread: ctx.thread,
    ...(ctx.in ? { in: ctx.in } : {}),
    trigger: ctx.trigger,
    hops: ctx.hops ?? 0,
    chat: ctx.chat,
    question: q,
    again: ctx.callId,
  });
  return posted.asked;
}

/**
 * Whether a call runs again once the question it asked was answered (its id is `<callId>:again`):
 * a reply came, whatever it says. What it asked for is there now (a sign-in), or it isn't, and
 * asking again would only loop. Never a yes: a call that needs one asks with `ask`, which says.
 */
export const ranAgain = (ctx: { callId: string }): boolean => ctx.callId.endsWith(":again");

/**
 * The answer, in the conversation, as part of what set it going: a reply to
 * the agent's question, when its turn waits on it (it goes on from there). A
 * run with no agent hears of it as an event instead.
 * It's for whom the agent was working: where someone else answers (a
 * computer's owner), the message is that person's (as staff, when they're
 * in the org as staff), saying who did.
 */
export async function told(
  ctx: Context,
  asked: Approval,
  text: string,
): Promise<void> {
  if (asked.run) {
    return await ctx.emit("approval.answered", {
      approval: asked._id,
      run: asked.run,
    });
  }
  const me = ctx.actor!.id;
  // Where the conversation is, wherever it was answered from.
  const by = ctx.as({
    ...(asked.for === me
      ? ctx.actor!
      : { kind: "person", id: asked.for, ...(asked.staff ? { staff: true } : {}) }),
    ...(asked.origin ? { origin: asked.origin } : {}),
    ...ledBy(asked as unknown as Actor),
    in: await placeOfThread(ctx, asked.thread),
  });
  const answered = asked.for === me
    ? {}
    : { via: { kind: "answer", name: nameOf(me, await namesFor(ctx, [me])).slice(0, 120) } };
  await by.call("chat.send", {
    thread: asked.thread,
    to: [asked.agent],
    text,
    ...(asked.question ? { replyTo: asked.question } : {}),
    ...answered,
  });
}

/**
 * What's asked about something that's gone (a computer forgotten, an
 * integration uninstalled): the asks go, but those a turn waits on, answered
 * no as their person would (`No: <detail>`): it goes on without it. Answered
 * before it's told, and kept so: a turn that found no answer would ask again.
 */
export async function withdraw(ctx: Context, filter: Record<string, unknown>): Promise<void> {
  const approvals = ctx.as().db.collection<Approval>("approval");
  const waiting = await approvals.find({
    ...filter,
    status: "pending",
    $or: [{ question: { $exists: true } }, { run: { $exists: true } }],
  });
  const _id = { $in: waiting.map((asked) => asked._id) };
  await approvals.updateMany({ _id, status: "pending" }, {
    $set: { status: "denied", decided: new Date().toISOString() },
  });
  await approvals.deleteMany({ $and: [filter, { _id: { $nin: _id.$in } }] });
  for (const asked of waiting) await told(ctx, asked, `No: ${asked.detail}`);
}

/** A yes for what a person set up to run, for one agent's kind of work on one thing. */
export type Letting = {
  owner: string;
  on: string;
  agent: string;
  work: string;
  origin: Origin;
  /** What the asking feature keeps of its own on the grant (computers: `computer`). */
  also?: Record<string, unknown>;
};

/**
 * A yes for what a person set up to run (a routine): this agent may do this
 * kind of work on this thing whenever it runs, as it is now. It replaces a
 * yes for an older version, and answers what already waits on it: every run
 * stopped there carries on.
 */
export async function letOrigin(ctx: Context, l: Letting): Promise<void> {
  const now = new Date().toISOString();
  const key = originKey(l.origin);
  const scope = { owner: l.owner, on: l.on, agent: l.agent, work: l.work };
  const grants = ctx.db.collection<Grant>("grant");
  // A yes for an older version (a card answered late) leaves one for a newer in place.
  const newer = await grants.findOne({ ...scope, origin: key, rev: { $gt: l.origin.rev } });
  if (!newer) {
    await grants.deleteMany({ ...scope, origin: key });
    await grants.insertOne({
      ...l.also,
      ...scope,
      origin: key,
      rev: l.origin.rev,
      at: now,
    } as Grant);
  }
  const approvals = ctx.db.collection<Approval>("approval");
  const waiting = await approvals.find({ ...scope, status: "pending" });
  for (const asked of waiting) {
    // Only what can be let for its routine (not what's asked every time).
    if (
      !asked.origin || originKey(asked.origin) !== key || asked.origin.rev !== l.origin.rev ||
      !asked.answers.includes("origin")
    ) continue;
    const { modifiedCount } = await approvals.updateOne({ _id: asked._id, status: "pending" }, {
      $set: { status: "allowed", grant: "origin", decided: now },
    });
    if (modifiedCount) await told(ctx, asked, `${said("origin", asked)}: ${asked.detail}`);
  }
}
