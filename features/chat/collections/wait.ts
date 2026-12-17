/** Waits: an agent paused until every message it sent, and every question its tools asked, has a reply. */
import { defineCollection } from "../../../runtime/mod.ts";
import type { Integer } from "../lib/types.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface WaitFields {
  agent: string;
  thread: string;
  // What the agent's turn answers, so it can answer once resumed.
  trigger: string;
  hops: Integer;
  // The logical turn that parked (it keeps its id when resumed), and whom it worked for.
  turn?: string;
  by?: { kind: string; id: string };
  // What it's parked on: its await calls (their ids, the sent messages'; each call says who still
  // owes a reply) and its tools' questions. Empty: the agent resumes. (Waits parked before calls
  // may still hold `<message>>agent`, a reply owed by one of several: delivery checks those off.)
  waitingFor: string[];
  received: string[];
  // The step that asked questions: its asked calls run again once they're answered.
  step?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<WaitFields>({});

export type Wait = WaitFields & { _id: string };
