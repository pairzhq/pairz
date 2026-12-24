/**
 * The routines feature's contract: what features built on it may import: the
 * shapes of a routine, a run of one, a schedule, and an entry of the
 * `routineEvents` resource (an event that may start one) and of the
 * `routines` one (its settings). The rest is reached by
 * name: its queries (`routine.list`, `routine.runs`, `routine.starts`), its Actions
 * (`routine.create`, `routine.update`, `routine.pause`, `routine.resume`,
 * `routine.delete`, `routine.run`, `routine.tools`) and the tools agents use
 * (`schedule_routine`, `list_routines`, `cancel_routine`). On the web, the
 * `routinePanels` resource: a View drawn on a routine's page, given the routine.
 */
export type { Listed as ListedRoutine, Routine, Starts } from "./collections/routine.ts";
export type { RoutineRun } from "./collections/routineRun.ts";
export type { Schedule } from "./lib/schedule.ts";
export type { Ref, RoutineEvent } from "./lib/about.ts";
export type { Call, RoutineSettings } from "./lib/routines.ts";

/** A `routinePanels` resource: a View drawn on a routine's page. */
export type RoutinePanel = { view: string; order?: number };
