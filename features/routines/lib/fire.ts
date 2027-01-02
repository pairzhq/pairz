/**
 * A routine's runs. Where it runs in several spaces, each has a run of its
 * own (`start`), set going one after another, `PACE` apart: a routine for two
 * hundred spaces starts as many turns over some minutes, not all at once.
 *
 * One run (`fire`), as its maker: it sends its message to its agent
 * (`chat.send`, marked as the routine's), calls its tool (`chat.tool`, with
 * no agent), or runs its other routine; and records how it went, on the
 * routine and as a run of its own. What it posts goes in its chat, in a new
 * one named as it says, or in the one of the document that started it. That
 * chat gone or moved to another space, it starts a new one and says so.
 *
 * Its work goes with the routine as its `origin`, on the actor, so it can be
 * let for this routine alone (see chat's lib/origin.ts), and where it runs
 * (`in`): its maker's work, done there for them, reaches
 * only there, as their agent's does, and what it costs is that space's.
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
 *   doesn't start, so work goes through each routine once at most, and
 *   ends. What didn't start is counted (`refused`), by the hour.
 * - **Once.** A run is written as it starts, by its id (its event's, its
 *   timer's, and its space's when there are several), then as it ended: a
 *   retry goes on with it, or answers as it went.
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
import {
  type Approval,
  type Origin,
  placeIn as chatPlace,
  type Ran as Called,
  type Thread,
} from "../../chat/contract.ts";
import { placeIn } from "../../chat/contract.ts";
import type { Routine } from "../collections/routine.ts";
import type { RoutineRun } from "../collections/routineRun.ts";
import { type About, contentOf, filled, filledIn } from "./about.ts";
import { chatTitle, invalid, keyOf, routinePath, toolsIn } from "./routines.ts";
import { listOf, may, nameOf, namesFor, only, outsideOf, sees } from "../../spaces/contract.ts";

/** The most a run keeps of what its tool answered. */
const KEPT = 500;

export type Ran = Pick<RoutineRun, "outcome" | "thread" | "error"> & {
  run: string;
  /** How many places it's running in, when there are several: each has a run of its own. */
  places?: number;
};

/** What starts a run: its id, the same however often it's tried; and by what. */
export type Start = {
  id: string;
  due?: string;
  by?: string;
  event?: string;
  about?: About;
  /** One of several that started together: which time it is, counted once for them all. */
  number?: number;
};

/** How long after one space's run the next one's starts. */
export const PACE = 2_000;

/**
 * Runs a routine in each of `places` (`placesOf`): here, when there's one; else each as its own
 * job, so that one that fails or takes long holds up no other, a while apart. They're all set in
 * one commit, and each is named by what started it and its space: tried again, none runs twice.
 */
export async function start(
  ctx: Context,
  routine: Routine,
  run: Start,
  places: string[],
): Promise<Ran> {
  const system = ctx.as();
  // Started before, when it ran in one place: it goes on there.
  const begun = places.length > 1 &&
    await system.db.collection<RoutineRun>("routineRun").findOne({ _id: run.id });
  if (begun) return await fire(ctx, routine, run, begun.in);
  if (places.length === 1) return await fire(ctx, routine, run, places[0]);
  if (!places.length) {
    return { run: run.id, outcome: "forbidden", error: "None of its spaces is in use." };
  }
  const number = (routine.runs ?? 0) + 1;
  await system.db.collection("routine").updateOne({ _id: routine._id }, { $inc: { runs: 1 } });
  const now = Date.now();
  await ctx.transaction((tx) => {
    for (const [i, place] of places.entries()) {
      const id = `${run.id}|${place}`;
      tx.schedule(
        "routine.go",
        { routine: routine._id, in: place, start: { ...run, id, number } },
        {
          at: now + i * PACE,
          id: `routine.go:${id}`,
        },
      );
    }
    return Promise.resolve();
  });
  return { run: run.id, outcome: "running", places: places.length };
}

/** How a run ended, as it's kept. */
type Ended = Pick<
  RoutineRun,
  "outcome" | "thread" | "message" | "output" | "call" | "started" | "error" | "note"
>;

/** One run, at `place`: a space, or where a chat several see is. */
export async function fire(
  ctx: Context,
  routine: Routine,
  run: Start,
  place: string,
): Promise<Ran> {
  const system = ctx.as();
  // What led here (none, for a person's own "Run now", or time): it doesn't start again from itself.
  if (routinesOf(ctx.actor).includes(routine._id)) return await refused(system, routine, place);
  const at = new Date().toISOString();
  const key = keyOf(routine, place, run.about);
  const begun = await system.transaction(async (tx) => {
    const runs = tx.db.collection<RoutineRun>("routineRun");
    const found = await runs.findOne({ _id: run.id });
    if (found) return found;
    await runs.updateMany({ routine: routine._id, in: place, last: true }, {
      $unset: { last: "" },
    });
    await runs.insertOne({
      _id: run.id,
      routine: routine._id,
      in: place,
      at,
      ...(run.due ? { due: run.due } : {}),
      ...(run.event ? { event: run.event } : {}),
      ...(run.about?.ref ? { about: run.about.ref } : {}),
      ...(key !== undefined ? { key } : {}),
      ...(run.by ? { by: run.by } : {}),
      last: true,
      outcome: "running",
    });
    return undefined;
  });
  // A run that already went (a retry of it) answers as it went.
  if (begun && begun.outcome !== "running") return ran(begun._id, begun);

  const theirs = personOf(ctx.actor) === routine.by && !routine.changedBy && !run.about;
  const running = ctx.as({
    kind: "person",
    id: routine.by,
    origin: originFor(routine),
    ...heldBy(ctx.actor),
    ...(theirs ? {} : { byEvent: true }),
    in: place,
  });
  const it: One = { routine, run, place, at, ...(key !== undefined ? { key } : {}) };
  let ended: Ended;
  try {
    ended = await done(ctx, running, it);
  } catch (error) {
    // Not a refusal: it's tried again, from its start.
    await system.db.collection("routineRun").deleteOne({ _id: run.id });
    throw error;
  }
  return await end(system, routine, run.id, ended, run.number === undefined);
}

/** A run as it goes: which, where, when, and the chat of its own it posts in (`key`). */
type One = { routine: Routine; run: Start; place: string; at: string; key?: string };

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

const ran = (run: string, of: Pick<RoutineRun, "outcome" | "thread" | "error">): Ran => ({
  run,
  outcome: of.outcome,
  ...(of.thread ? { thread: of.thread } : {}),
  ...(of.error ? { error: of.error } : {}),
});

/** One its own work set off, which doesn't start: counted with the others of its hour. */
async function refused(system: Context, routine: Routine, place: string): Promise<Ran> {
  const at = new Date().toISOString();
  const run = `${routine._id}@loop:${at.slice(0, 13)}|${place}`;
  const error = "Its own work set it off: it didn't start.";
  await system.db.collection("routineRun").updateOne({ _id: run }, {
    $set: { routine: routine._id, in: place, outcome: "refused", at, error },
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
  place: string,
): Promise<Ended | undefined> {
  if (await may(running, "write", place)) return undefined;
  const name = await makerOf(system, routine);
  return {
    outcome: "forbidden",
    error: routine.in.length === 1 && routine.in[0] === place
      ? `${name} can't write in this space anymore, and the routine sends as them.`
      : `${name} can't write here, and the routine sends as them.`,
  };
}

/** Does what the routine does, as its maker where it runs (`running`); a refusal is how it ended. */
async function done(ctx: Context, running: Context, it: One): Promise<Ended> {
  const { routine, run, place } = it;
  const system = ctx.as();
  const out = await unable(system, running, routine, place);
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
    if (routine.tool) return await called(system, running, it);
    if (routine.routine) return await chained(running, it);
    return await sent(system, running, it);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (!code) throw error;
    return {
      outcome: code === "forbidden" ? "forbidden" : "failed",
      error: (error as Error).message,
    };
  }
}

/**
 * The chat a run posts in, while it's there and seen where it runs: the one it was made for, else
 * its last run's here; and, of those it had, that they're gone.
 */
async function chatOf(system: Context, { routine, place, key }: One) {
  const last = async () =>
    key === undefined ? undefined : (await system.db.collection<RoutineRun>("routineRun").find(
      { routine: routine._id, key, thread: { $exists: true } },
      { sort: { at: -1 }, limit: 1 },
    ))[0]?.thread;
  let had = false;
  for (const one of [() => routine.post === "same" ? routine.thread : undefined, last]) {
    const id = await one();
    if (!id) continue;
    had = true;
    const chat = await system.db.collection<Thread>("thread").findOne({ _id: id });
    const at = chatPlace(chat);
    if (at !== undefined && (at === place || sees(await listOf(at, system), place))) {
      return { into: id };
    }
  }
  return had && only(routine.in) !== undefined
    ? { note: "Its chat was gone or moved to another space, so it started a new one." }
    : {};
}

/** What a run's new chat is called: named for the run or what started it, else the routine's name. */
const titleOf = ({ routine, run, at }: One) =>
  routine.post === "same" ? routine.name : chatTitle(
    { ...routine, ...(run.number === undefined ? {} : { runs: run.number - 1 }) },
    run.due ?? at,
    run.about,
  );

/** Its message, sent to its agent, with what started it after what it asks. */
async function sent(system: Context, running: Context, it: One): Promise<Ended> {
  const { routine, run, place } = it;
  const { into, note } = await chatOf(system, it);
  const text = filled(routine.text!, run.about);
  const { thread, message } = await running.call<{ thread: string; message: string }>("chat.send", {
    // A new chat each run is named for the run, until its agent names it for what it found.
    ...(into ? { thread: into } : { in: place, title: titleOf(it) }),
    text: run.about ? `${text}\n\n${contentOf(run.about)}` : text,
    to: [routine.agent],
    via: viaOf(routine),
  });
  return { outcome: "sent", thread, message, ...(note ? { note } : {}) };
}

/** The routine it runs, where it is, about what started this one: whether it started. */
async function chained(running: Context, { routine, run, place }: One): Promise<Ended> {
  const other = await running.call<Ran>("routine.run", {
    routine: routine.routine,
    in: place,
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
async function called(system: Context, running: Context, it: One): Promise<Ended> {
  const { routine, run, place } = it;
  const { name, input: given = {} } = routine.tool!;
  if (!Object.hasOwn(await toolsIn(running, place), name)) {
    throw invalid(
      byEvent(running.actor)
        ? `The tool "${name}" isn't here for a run its maker didn't start: none of this space's ` +
          "agents has it anymore, or it's a person's own app."
        : `None of this space's agents has the tool "${name}" anymore.`,
    );
  }
  const { into, note } = await chatOf(system, it);
  const thread = into ??
    (await running.call<{ thread: string }>("chat.open", { in: place, title: titleOf(it) })).thread;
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
  const chat = await system.db.collection<Thread>("thread").findOne({ _id: at.thread });
  await system.db.collection("message").replaceOne({ _id: at.run }, {
    thread: at.thread,
    in: chatPlace(chat) ?? running.in,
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

/** A run ended, or waits: written on it, and counted on its routine when it's new (`first`). */
async function end(
  system: Context,
  routine: Routine,
  run: string,
  ended: Ended,
  first: boolean,
): Promise<Ran> {
  await system.transaction(async (tx) => {
    await tx.db.collection("routineRun").updateOne({ _id: run }, {
      $set: ended,
      ...(ended.call ? {} : { $unset: { call: "" } }),
    });
    if (first) {
      await tx.db.collection("routine").updateOne({ _id: routine._id }, { $inc: { runs: 1 } });
    }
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
    return await end(system, routine, run._id, {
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
  const out = await unable(system, running, routine, run.in);
  if (out) {
    return await end(system, routine, run._id, { ...out, thread: run.thread }, false);
  }
  const ended = await call(system, running, routine, {
    run: run._id,
    thread: run.thread,
    id: `${run.call.id}:again`,
    name: run.call.name,
    input: run.call.input,
  });
  return await end(system, routine, run._id, ended, false);
}
