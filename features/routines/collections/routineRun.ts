/**
 * A routine's runs, one each time it ran (on time, when something happened,
 * by another routine, or "Run now"): when, what started it, the chat it
 * posted in, and how it went (`OUTCOME`, lib/routines.ts), with why when it
 * didn't go. A routine that runs in several spaces has one in each, in the
 * space it ran in (`in`); those posting in one chat that several spaces see
 * are one, where the chat is.
 *
 * One an event started is `<routine>@<event>`, so the same event never runs
 * it twice. Those that didn't start (its own work, the hour's most) are one
 * document an hour, counting them (`times`).
 *
 * The latest in each place says it is (`last`), so how many routines went is read in one go.
 */
import { defineCollection, type Infer } from "../../../runtime/mod.ts";
import type { Ref } from "../lib/about.ts";
import type { OUTCOME } from "../lib/routines.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RoutineRunFields {
  routine: string;
  // Where it ran: a space, or the place of a chat several see (spaces' `placeOf`).
  in: string;
  // When it ran.
  at: string;
  // When it was due, for a run on time.
  due?: string;
  // The event that started it, by its type, and the document it's about.
  event?: string;
  about?: Ref;
  // Which chat it posts in, where it has one for each space, or for each document: what its other
  // runs look it up by.
  key?: string;
  // The routine's latest there.
  last?: boolean;
  outcome: Infer<typeof OUTCOME>;
  // The chat it posted in, and its message there (a tool's: its call).
  thread?: string;
  message?: string;
  // What its tool answered, shortly; and the call it's at, with its input, while it waits.
  output?: string;
  call?: { id: string; name: string; input: Record<string, unknown> };
  // The run it started of another routine.
  started?: string;
  error?: string;
  // How many times it didn't start, for the same reason, in that hour.
  /** @integer */
  times?: number;
  // Something it went well despite: its chat was gone, so it started a new one.
  note?: string;
  // Who asked for it now ("Run now"), a person's id; none when time or an event did.
  by?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RoutineRunFields>({
  indexes: [
    ["routine", "at"],
    ["routine", "key"],
    { fields: ["routine"], where: { last: true } },
  ],
});

export type RoutineRun = RoutineRunFields & { _id: string };
