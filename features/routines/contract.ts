/**
 * The routines feature's contract: what features built on it may import: the
 * shapes of a routine, a run of one, a schedule, and an entry of the
 * `routineEvents` resource (an event that may start one, and whether what
 * the routine answers to is still there) and of the `routines` one (its
 * settings);
 * a routine's page (`routinePath`); and a schedule as given, checked
 * (`normalize`: it throws what's wrong with one). The rest is reached by
 * name: its queries (`routine.list`, `routine.runs`, `routine.places`, `routine.starts`), its Actions
 * (`routine.create`, `routine.update`, `routine.pause`, `routine.resume`,
 * `routine.delete`, `routine.run`, `routine.tools`) and the tools agents use
 * (`schedule_routine`, `list_routines`, `cancel_routine`). On the web, the
 * `routinePanels` resource: a View drawn on a routine's page, given the routine;
 * and the View `routine.form`, the form one is made and changed with, for a
 * feature that says what starts it (`RoutineFormHints`).
 */
export type {
  Last as LastRun,
  Listed as ListedRoutine,
  Routine,
  Starts,
} from "./collections/routine.ts";
export type { RoutineRun } from "./collections/routineRun.ts";
import type { Schedule } from "./lib/schedule.ts";
export type { Schedule };
export type { Happened, Ref, RoutineEvent } from "./lib/about.ts";
export { type Given as GivenSchedule, normalize } from "./lib/schedule.ts";
export { type Call, routinePath } from "./lib/routines.ts";

/** A `routinePanels` resource: a View drawn on a routine's page. */
export type RoutinePanel = { view: string; order?: number };

/**
 * What the View `routine.form` takes (its item `{ _id }`: the routine to change; without, a new
 * one), where another feature says what starts it: a workflow's column, when a card enters it.
 */
export type RoutineFormHints = {
  /** Where a new one is made: a space, `"*"`, or the place of what starts it (spaces' `placeOf`). */
  in: string;
  /** What starts it, which the form then doesn't ask. */
  schedule: Extract<Schedule, { kind: "event" }>;
  /** Parts of what starts it, to put in what it asks: `{ name: "Title", part: "{card.title}" }`. */
  parts?: { name: string; part: string }[];
  /** Saved; or left as it was. */
  done(routine: string): void;
  cancel(): void;
};
