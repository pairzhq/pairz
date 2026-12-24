/**
 * One run of a routine, as its maker: it sends its message to its agent
 * (`chat.send`, marked as the routine's), calls its tool (`chat.tool`, with
 * no agent), or runs its other routine; and records how it went, on the
 * routine and as a run of its own. What it posts goes in its chat, in a new
 * one named as it says, or in the one of the document that started it. That
 * chat gone or moved to another space, it starts a new one and says so.
 *
 * Its work goes with the routine as its `origin`, on the actor, so it can be
 * let for this routine alone (see chat's lib/origin.ts), and in the
 * routine's space (`in`): its maker's work, done there for them, reaches
 * only there, as their agent's does.
 *
 * - **What started it** (`about`), when an event did: the document its event
 *   holds, which the maker must read there now too. What the routine says of
 *   it is filled in, and an agent reads the whole of it after what it's
 *   asked, as content. Work it starts doesn't read its maker's Personal
 *   space, nor uses their own apps (`byEvent`, reach.ts): they didn't ask, and
 *   anyone there may write what's in it. The same holds for one someone else
 *   ran, or had do something else (`changedBy`): a manager may change a
 *   routine, not read its maker's notes with it. And what an agent from
 *   outside is held to goes with what its work sets off.
 * - **Loops.** The actor carries every routine whose run led here
 *   (`routinesOf`), however far its work went on: one already among them
 *   doesn't start, nor does a sixth in a row; and events and other routines
 *   start each one so many times an hour at most (`runsPerHour`). What
 *   didn't start is counted (`refused`), by the hour.
 * - **Once.** A run is written as it starts, by its id (its event's, its
 *   timer's), then as it ended: a retry goes on with it, or answers as it
 *   went.
 * - **Waiting.** A tool that needs someone's yes leaves its run `waiting`,
 *   and goes on once they answer (`goOn`), with the same input.
 *
 * A maker who can no longer write where it posts (they left the space) makes
 * the run fail as `forbidden`; a refused send (the agent no longer answers
 * there) fails it with chat's words. Either is recorded, not retried: it
 * would fail the same way again. Records are the system's, so a run its
 * maker can't see still says why.
 */
import {
  type Actor,
  byEvent,
  type Context,
  ledBy,
  personOf,
  routinesOf,
} from "../../../runtime/mod.ts";
import type { Approval, Origin, Ran as Called, Thread } from "../../chat/contract.ts";
import type { Routine } from "../collections/routine.ts";
import type { RoutineRun } from "../collections/routineRun.ts";
import { type About, contentOf, filled, filledIn } from "./about.ts";
import {
  CHAIN,
  chatTitle,
  invalid,
  routinePath,
  type RoutineSettings,
  timing,
  toolsIn,
} from "./routines.ts";
import { may, nameOf, namesFor, outsideOf } from "../../spaces/contract.ts";

const HOUR = 3_600_000;
/** The most a run keeps of what its tool answered. */
const KEPT = 500;

export type Ran = Pick<RoutineRun, "outcome" | "thread" | "error"> & { run: string };

/** What starts a run: its id, the same however often it's tried; and by what. */
export type Start = {
  id: string;
  due?: string;
  by?: string;
  event?: string;
  about?: About;
  key?: string;
};

/** How a run ended, as it's kept. */
type Ended = Pick<
  RoutineRun,
  "outcome" | "thread" | "message" | "output" | "call" | "started" | "error" | "note"
>;

export async function fire(ctx: Context, routine: Routine, run: Start): Promise<Ran> {
  const system = ctx.as();
  // What led here (none, for a person's own "Run now", or time): it doesn't start again from itself.
  const chain = routinesOf(ctx.actor);
  if (chain.includes(routine._id)) {
    return await refused(system, routine, "loop", "Its own work set it off: it didn't start.");
  }
  if (chain.length >= CHAIN) {
    return await refused(
      system,
      routine,
      "chain",
      `${CHAIN} routines in a row led to it, the most there may be: it didn't start.`,
    );
  }
  const at = new Date().toISOString();
  const most = chain.length || byEvent(ctx.actor) ? hourly(ctx) : Infinity;
  const begun = await system.transaction(async (tx) => {
    const runs = tx.db.collection<RoutineRun>("routineRun");
    const found = await runs.findOne({ _id: run.id });
    if (found) return found;
    if (most !== Infinity) {
      const since = new Date(Date.now() - HOUR).toISOString();
      const lately = await runs.countDocuments({
        routine: routine._id,
        at: { $gt: since },
        outcome: { $ne: "refused" },
      });
      if (lately >= most) return "enough" as const;
    }
    await runs.insertOne({
      _id: run.id,
      routine: routine._id,
      in: routine.in,
      at,
      ...(run.due ? { due: run.due } : {}),
      ...(run.event ? { event: run.event } : {}),
      ...(run.about?.ref ? { about: run.about.ref } : {}),
      ...(run.key !== undefined ? { key: run.key } : {}),
      ...(run.by ? { by: run.by } : {}),
      outcome: "running",
    });
    return undefined;
  });
  if (begun === "enough") {
    return await refused(
      system,
      routine,
      "hour",
      `It ran ${most} times in an hour, the most it may: what came next didn't start it.`,
    );
  }
  // A run that already went (a retry of it) answers as it went.
  if (begun && begun.outcome !== "running") return ran(begun._id, begun);

  const theirs = personOf(ctx.actor) === routine.by && !routine.changedBy && !run.about;
  const running = ctx.as({
    kind: "person",
    id: routine.by,
    origin: originFor(routine),
    ...heldBy(ctx.actor),
    ...(theirs ? {} : { byEvent: true }),
    in: routine.in,
  });
  let ended: Ended;
  try {
    ended = await done(ctx, running, routine, run, at);
  } catch (error) {
    // Not a refusal: it's tried again, from its start.
    await system.db.collection("routineRun").deleteOne({ _id: run.id });
    throw error;
  }
  return await end(system, routine, run.id, at, ended, true);
}

/** What an actor's work is held to when an agent from outside is behind it, for what it sets off. */
export function heldBy(actor: Actor | undefined): Partial<Pick<Actor, "outside">> {
  const outside = outsideOf(actor);
  return outside ? { outside } : {};
}

/** A routine as what sets its work going: what a yes to it is for. */
export const originFor = (routine: Routine): Origin => ({
  kind: "routine",
  id: routine._id,
  name: routine.name,
  rev: routine.rev ?? 0,
  path: routinePath(routine._id),
});

/** What a routine's messages say sent them. */
const viaOf = (routine: Routine) => ({
  kind: "routine",
  name: routine.name.slice(0, 120),
  path: routinePath(routine._id),
});

/** The most times an hour events and other routines start each routine (the `routines` resource). */
const hourly = (ctx: Pick<Context, "resources">): number =>
  (ctx.resources.routines as RoutineSettings | undefined)?.runsPerHour ?? Infinity;

const ran = (run: string, of: Pick<RoutineRun, "outcome" | "thread" | "error">): Ran => ({
  run,
  outcome: of.outcome,
  ...(of.thread ? { thread: of.thread } : {}),
  ...(of.error ? { error: of.error } : {}),
});

/** One that didn't start, counted with the others of its hour that didn't for the same reason. */
async function refused(
  system: Context,
  routine: Routine,
  why: "loop" | "chain" | "hour",
  error: string,
): Promise<Ran> {
  const at = new Date().toISOString();
  const run = `${routine._id}@${why}:${at.slice(0, 13)}`;
  await system.db.collection("routineRun").updateOne({ _id: run }, {
    $set: { routine: routine._id, in: routine.in, outcome: "refused", at, error },
    $inc: { times: 1 },
  }, { upsert: true });
  return { run, outcome: "refused", error };
}

const makerOf = async (system: Context, { by }: Pick<Routine, "by">) =>
  nameOf(by, await namesFor(system, [by]));

/** How a run ends when its maker may no longer write where it posts; none, when they may. */
async function unable(
  system: Context,
  running: Context,
  routine: Routine,
): Promise<Ended | undefined> {
  if (await may(running, "write", routine.in)) return undefined;
  const name = await makerOf(system, routine);
  return {
    outcome: "forbidden",
    error: `${name} can't write in this space anymore, and the routine sends as them.`,
  };
}

/** Does what the routine does, as its maker where it runs (`running`); a refusal is how it ended. */
async function done(
  ctx: Context,
  running: Context,
  routine: Routine,
  run: Start,
  at: string,
): Promise<Ended> {
  const system = ctx.as();
  const out = await unable(system, running, routine);
  if (out) return out;
  // What started it, its maker reads too: the event's words are no way round the rules.
  const { ref, gone } = run.about ?? {};
  if (ref && !gone && !await running.db.collection(ref.collection).findOne({ _id: ref.id })) {
    return {
      outcome: "forbidden",
      error: `What started it is gone, or ${await makerOf(system, routine)} can't read it.`,
    };
  }
  try {
    if (routine.tool) return await called(system, running, routine, run, at);
    if (routine.routine) return await chained(running, routine, run);
    return await sent(system, running, routine, run, at);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (!code) throw error;
    return {
      outcome: code === "forbidden" ? "forbidden" : "failed",
      error: (error as Error).message,
    };
  }
}

/** The chat a run posts in, while it's still there and still in its space; and one it had, gone. */
async function chatOf(system: Context, routine: Routine, run: Start) {
  const [last] = routine.post === "card" && run.key !== undefined
    ? await system.db.collection<RoutineRun>("routineRun").find(
      { routine: routine._id, key: run.key, thread: { $exists: true } },
      { sort: { at: -1 }, limit: 1 },
    )
    : [];
  const had = routine.post === "same" ? routine.thread : last?.thread;
  if (!had) return {};
  const chat = await system.db.collection<Thread>("thread").findOne({ _id: had });
  return chat?.in === routine.in ? { into: chat._id } : {
    note: "Its chat was gone or moved to another space, so it started a new one.",
  };
}

/** What a run's new chat is called: named for the run or what started it, else the routine's name. */
const titleOf = (routine: Routine, run: Start, at: string) =>
  routine.post === "same" ? routine.name : chatTitle(routine, run.due ?? at, run.about);

/** Its message, sent to its agent, with what started it after what it asks. */
async function sent(
  system: Context,
  running: Context,
  routine: Routine,
  run: Start,
  at: string,
): Promise<Ended> {
  const { into, note } = await chatOf(system, routine, run);
  const text = filled(routine.text!, run.about);
  const { thread, message } = await running.call<{ thread: string; message: string }>("chat.send", {
    // A new chat each run is named for the run, and its agent may name it for what it found.
    ...(into ? { thread: into } : {
      in: routine.in,
      title: titleOf(routine, run, at),
      ...(routine.post === "new" ? { renamable: true } : {}),
    }),
    text: run.about ? `${text}\n\n${contentOf(run.about)}` : text,
    to: [routine.agent],
    via: viaOf(routine),
  });
  return { outcome: "sent", thread, message, ...(note ? { note } : {}) };
}

/** The routine it runs, about what started this one: whether it started. */
async function chained(running: Context, routine: Routine, run: Start): Promise<Ended> {
  const other = await running.call<Ran>("routine.run", {
    routine: routine.routine,
    after: run.id,
    ...(run.about?.ref ? { about: run.about.ref } : {}),
  });
  const went = !["failed", "forbidden", "refused"].includes(other.outcome);
  return {
    outcome: went ? "done" : "failed",
    started: other.run,
    ...(other.thread ? { thread: other.thread } : {}),
    ...(went ? {} : { error: `The routine it runs didn't go: ${other.error}` }),
  };
}

/** Its tool, called with no agent, and shown in its chat as a call. */
async function called(
  system: Context,
  running: Context,
  routine: Routine,
  run: Start,
  at: string,
): Promise<Ended> {
  const { name, input: given = {} } = routine.tool!;
  if (!Object.hasOwn(await toolsIn(running, routine.in), name)) {
    throw invalid(
      byEvent(running.actor)
        ? `The tool "${name}" isn't here for a run its maker didn't start: none of this space's ` +
          "agents has it anymore, or it's a person's own app."
        : `None of this space's agents has the tool "${name}" anymore.`,
    );
  }
  const { into, note } = await chatOf(system, routine, run);
  const thread = into ??
    (await running.call<{ thread: string }>("chat.open", {
      in: routine.in,
      title: titleOf(routine, run, at),
    })).thread;
  const input = filledIn(given, run.about) as Record<string, unknown>;
  const ended = await call(system, running, routine, {
    run: run.id,
    thread,
    id: run.id,
    name,
    input,
  });
  return { ...ended, ...(note ? { note } : {}) };
}

/** One call of a routine's tool, on the record and in its chat; again once it was let. */
async function call(
  system: Context,
  running: Context,
  routine: Routine,
  at: { run: string; thread: string; id: string; name: string; input: Record<string, unknown> },
): Promise<Ended> {
  const { name } = at;
  const { output, failed, share, waiting } = await running.call<Called>("chat.tool", {
    name,
    input: at.input,
    at: { agent: routine.name, thread: at.thread, trigger: at.run, callId: at.id, run: at.run },
  });
  await system.db.collection("message").replaceOne({ _id: at.run }, {
    thread: at.thread,
    in: routine.in,
    from: routine.by,
    to: [],
    private: true,
    via: viaOf(routine),
    toolCalls: [{ id: at.run, name, input: at.input, output }],
    at: new Date().toISOString(),
  }, { upsert: true });
  const shown = { thread: at.thread, message: at.run };
  if (waiting) return { ...shown, outcome: "waiting", call: { id: at.id, name, input: at.input } };
  // What a tool says went wrong reads "Error: …", thrown or told.
  const error = share
    ? `It would show ${share.named ?? "others"} what this space draws on, and not everyone there ` +
      "can see it: a routine's tool has no one to ask."
    : failed?.told ?? (output.startsWith("Error: ") ? output.slice("Error: ".length) : undefined);
  return error
    ? { ...shown, outcome: "failed", error: error.slice(0, KEPT) }
    : { ...shown, outcome: "done", output: output.slice(0, KEPT) };
}

/** A run ended, or waits: written on it and on its routine, counted when it's new (`first`). */
async function end(
  system: Context,
  routine: Routine,
  run: string,
  at: string,
  ended: Ended,
  first: boolean,
): Promise<Ran> {
  const { outcome, thread, error } = ended;
  const next = timing(routine.schedule, Date.now(), routine.since).next;
  await system.transaction(async (tx) => {
    await tx.db.collection("routineRun").updateOne({ _id: run }, {
      $set: ended,
      ...(ended.call ? {} : { $unset: { call: "" } }),
    });
    await tx.db.collection("routine").updateOne({ _id: routine._id }, {
      $set: {
        last: { at, outcome, ...(thread ? { thread } : {}), ...(error ? { error } : {}) },
        ...(next && !routine.paused ? { next } : {}),
        ...(routine.post === "same" && thread ? { thread } : {}),
      },
      ...(!next || routine.paused ? { $unset: { next: "" } } : {}),
      ...(first ? { $inc: { runs: 1 } } : {}),
    });
  });
  // Answered already, while its tool was still ending: it goes on from here.
  if (ended.call) {
    const answered = await system.db.collection<Approval>("approval").findOne({
      call: ended.call.id,
      status: { $ne: "pending" },
    });
    if (answered) return await goOn(system, answered) ?? ran(run, ended);
  }
  return ran(run, ended);
}

/**
 * A run whose tool waited for a yes, once it's answered (`asked`): called
 * again with the same input, as whom it ran as, or over, on a no. One gone,
 * or gone on already, is left alone.
 */
export async function goOn(system: Context, asked: Approval): Promise<Ran | undefined> {
  const runs = system.db.collection<RoutineRun>("routineRun");
  const waits = { _id: asked.run!, "call.id": asked.call };
  const run = await runs.findOne(waits);
  const routine = run && await system.db.collection<Routine>("routine").findOne({
    _id: run.routine,
  });
  if (!run?.call || !routine || !run.thread) return undefined;
  // One goes on once, whoever finds it answered first; a retry of that one, again.
  const mine = await runs.updateOne({ ...waits, outcome: "waiting" }, {
    $set: { outcome: "running" },
  });
  if (!mine.modifiedCount && !(system.retry && run.outcome === "running")) return undefined;
  if (asked.status !== "allowed") {
    const error = `The answer was no: ${asked.text ?? asked.detail}`;
    return await end(system, routine, run._id, run.at, {
      outcome: "refused",
      thread: run.thread,
      error,
    }, false);
  }
  const running = system.as({
    kind: "person",
    id: asked.for,
    origin: asked.origin,
    ...ledBy(asked as unknown as Actor),
    ...heldBy(asked as unknown as Actor),
    in: run.in,
  });
  // They may have left the space, or lost their role there, while it waited.
  const out = await unable(system, running, routine);
  if (out) {
    return await end(system, routine, run._id, run.at, { ...out, thread: run.thread }, false);
  }
  const ended = await call(system, running, routine, {
    run: run._id,
    thread: run.thread,
    id: `${run.call.id}:again`,
    name: run.call.name,
    input: run.call.input,
  });
  return await end(system, routine, run._id, run.at, ended, false);
}
