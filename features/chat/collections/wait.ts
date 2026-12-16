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
  // Messages still without a reply (its own and its tools' questions; one sent to several, each
  // one's reply: `<message>>agent`). Empty: the agent resumes.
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
