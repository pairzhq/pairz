/**
 * Routines: something done by itself in a space, on a schedule or when
 * something happens there ("every weekday at 9:00, ask @researcher for the
 * news on X"; "when a card is done, …"). Each does one thing: sends a
 * message (`text`) to an agent (`agent`), calls a tool (`tool`) with no
 * agent, or runs another routine (`routine`); when (`schedule`); where
 * (`in`: once in each space on its list, lib/places.ts); and where
 * it posts: always the same chat (`post`: the chat in `thread`, the one it
 * was made from, or the first run's in each space), a new one each run, named by
 * `chatName`, or one for each document that starts it.
 * It runs as whoever made it (`by`), reaching only what they reach; it's
 * paused, or not (by something else, it says why: `pausedFor`); and it keeps
 * when it runs next. `rev` counts changes to what
 * it does (what, on what, as whom): a yes given for it covers the version it
 * was given for. Its queries, for front ends:
 *
 * - `list`: the routines that run in a space, or the org's (`{ in: "*" }`:
 *   all the asker sees, but Personal spaces'), or one of them (`routine`), each with whether the asker
 *   may change it (`editable`: its maker, or who manages every space on its
 *   list), whether its maker is gone from there (`left`: it can't run as
 *   them), and how its last run there went, as the asker sees it (`last`);
 * - `runs`: a routine's runs (`{ routine, limit? }`), newest first, those
 *   the asker sees;
 * - `places`: where one runs when it does, now (`{ routine }`), of what the
 *   asker sees: spaces, or a chat's place that several of them see;
 * - `starts`: the events that may start one, each with how people read it.
 */
import { defineCollection, type Infer, people, type ReadContext } from "../../../runtime/mod.ts";
import type { Call, Outcome, POST } from "../lib/routines.ts";
import type { Schedule } from "../lib/schedule.ts";
import { eventsOf } from "../lib/about.ts";
import type { RoutineRun } from "./routineRun.ts";
import {
  ALL,
  isPersonal,
  listedFrom,
  reachOf,
  rightsTo,
  type Seen,
} from "../../spaces/contract.ts";
import { placesOf } from "../lib/places.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RoutineFields {
  // Where it runs, and who sees it: spaces, or all of them (spaces' `Seen`).
  in: string[];
  // What it's called: "Morning news".
  name: string;
  // What it does, one of these. What it sends each time, as its maker would say it, and the agent
  // it sends it to. What it says of what started it (`{card.title}`) is filled in each run.
  text?: string;
  agent?: string;
  // Or the tool it calls, with no agent, and its input, filled in the same way.
  tool?: { name: string; input?: Record<string, unknown> };
  // Or the routine it runs, by its id, which runs wherever this one does.
  routine?: string;
  // When (see lib/schedule.ts).
  schedule: Record<string, unknown>;
  // Where it posts: always the same chat, a new one each run, or one for each document that
  // starts it.
  post: Infer<typeof POST>;
  // The same chat, when it was made from one: else its first run's, in each space (its runs say).
  thread?: string;
  // A new chat's name: `{name}`, `{date}`, `{time}` and `{run}` are filled in each run.
  chatName?: string;
  // When it was paused: it doesn't run until it's resumed.
  paused?: string;
  // Why, when something else paused it (the column it answered to is gone).
  pausedFor?: string;
  // Who made it, a person's id: it runs as them.
  by: string;
  // Who last changed what it does, when that isn't its maker: it runs without what's its maker's
  // alone (their Personal space, their own apps) until they save it.
  changedBy?: string;
  // Which version of what it does; none yet is 0.
  /** @integer */
  rev?: number;
  at: string;
  updated?: string;
  // When it runs next, while it's set to.
  next?: string;
  // When an `hours` schedule's beat started.
  since?: string;
  // How many times it has run: once each time, however many the spaces.
  /** @integer */
  runs?: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Routine = {
  _id: string;
  in: Seen;
  name: string;
  text?: string;
  agent?: string;
  tool?: Call;
  routine?: string;
  schedule: Schedule;
  post: "new" | "same" | "card";
  chatName?: string;
  thread?: string;
  paused?: string;
  pausedFor?: string;
  by: string;
  changedBy?: string;
  rev?: number;
  at: string;
  updated?: string;
  next?: string;
  since?: string;
  runs?: number;
};

/** How a run went, as a list says its routine's last. */
export type Last = { at: string; outcome: Outcome; thread?: string; error?: string };

/** An event that may start a routine, as `routine.starts` answers: its type, and how it reads. */
export type Starts = { type: string; title: string };

/** A routine as `routine.list` answers: with what the asker may do, whether it can run, and how it last went. */
export type Listed = Routine & { editable: boolean; left: boolean; last?: Last };

/** A place that isn't one space: all of them, or a chat several see. */
const SHARED = /^(\*|\w+:)/;

/** How each routine's last run at `place` went (the org's: anywhere), of those the asker sees. */
async function lastOf(
  routines: Routine[],
  place: string,
  ctx: ReadContext,
): Promise<Map<string, Last>> {
  const runs = await ctx.db.collection<RoutineRun>("routineRun").find(
    { routine: { $in: routines.map((r) => r._id) }, last: true },
    {
      sort: { at: 1 },
      projection: { routine: 1, in: 1, at: 1, outcome: 1, thread: 1, error: 1 },
    },
  );
  const one = new Set(routines.filter((r) => r.in.length === 1).map((r) => r._id));
  return new Map(
    runs.filter((run) =>
      place === ALL || one.has(run.routine) || run.in === place || SHARED.test(run.in)
    ).map(({ routine, at, outcome, thread, error }) => [
      routine,
      { at, outcome, ...(thread ? { thread } : {}), ...(error ? { error } : {}) },
    ]),
  );
}

/** Whether whoever made a routine is gone from where it's listed: none of it reaches them. */
async function leftBy(routine: Routine, place: string, ctx: ReadContext): Promise<boolean> {
  const reach = await reachOf({ kind: "person", id: routine.by }, ctx);
  const at = place === ALL ? routine.in : [place];
  return !at.some((one) => reach.get(one)?.can.has("read"));
}

export default defineCollection<RoutineFields>({
  indexes: [
    ["in", "at"],
    { fields: ["at"], where: { "in.1": { $exists: true } } },
  ],
  queries: {
    list: {
      description: "The routines that run in a space, or the org's, each with whether the asker " +
        "may change it",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (routines, given, ctx) => {
        const params = given as { in: string; routine?: string };
        if (typeof params?.in !== "string") return [];
        const place = params.in;
        // What runs in all spaces runs in no Personal one.
        const where = isPersonal(place) ? { in: place } : listedFrom(place, ctx);
        const found = await routines.find(
          params.routine === undefined ? where : { $and: [{ _id: params.routine }, where] },
          { sort: { at: 1 } },
        ) as unknown as Routine[];
        const me = ctx.actor?.kind === "person" ? ctx.actor.id : undefined;
        const lasts = found.length ? await lastOf(found, place, ctx) : new Map<string, Last>();
        return await Promise.all(found.map(async (r): Promise<Listed> => {
          const [{ whole }, left] = await Promise.all([
            rightsTo(ctx, r.in, "manage"),
            leftBy(r, place, ctx),
          ]);
          const last = lasts.get(r._id);
          return { ...r, editable: whole || r.by === me, left, ...(last ? { last } : {}) };
        }));
      },
    },
    starts: {
      description: "The events that may start a routine, each with how people read it",
      allow: people,
      run: (_, __, ctx): Starts[] =>
        Object.entries(eventsOf(ctx.resources)).flatMap(([type, event]) =>
          event ? [{ type, title: event.title }] : []
        ),
    },
    places: {
      description: "Where a routine runs when it does, now: its spaces, or a chat they share",
      allow: people,
      run: async (routines, given, ctx): Promise<string[]> => {
        const { routine } = given as { routine: string };
        const found = await routines.findOne({ _id: routine }) as unknown as Routine | null;
        return found ? await placesOf(found, ctx) : [];
      },
    },
    runs: {
      description: "A routine's runs, newest first",
      allow: people,
      run: (_, given, ctx) => {
        const params = given as { routine: string; limit?: number };
        return ctx.db.collection<RoutineRun>("routineRun").find({ routine: params.routine }, {
          sort: { at: -1 },
          limit: Math.min(params.limit ?? 20, 100),
        });
      },
    },
  },
});
