/**
 * Calls, as releases before 1.0.0-rc.106 kept them: one record for each message an agent's turn
 * sent, each question its tools asked, and each job it was to be told of. Nothing writes them
 * now: what comes back is a reply (the sent message's `mode`, `step` and `home`, and its step's
 * `awaits`; computers keeps its jobs). They're here only for the migration that takes the open
 * ones into that, once, and deletes them all (`chat.upgradeCalls`; a job's, `computer.upgradeJobs`).
 * The collection goes in a later release.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CallFields {
  // The logical turn that sent it, its agent, and its home: the thread its turn works in.
  turn: string;
  agent: string;
  thread: string;
  // What the sender's turn answers, and how many agent messages in a row led to it.
  trigger: string;
  hops: number;
  // `await` or `notify`.
  mode: string;
  // Whose work it is: the person its turn worked for, as they were.
  by?: {
    kind: string;
    id: string;
    [more: string]: unknown;
  };
  // Everyone it was sent to, and those who still owed a reply.
  to: string[];
  pending: string[];
  // Settled without waking anyone (an answer to a stop, or past the hop limit).
  silent?: boolean;
  // An await call's park: the id of the step that parked its turn.
  parked?: string;
  // `ask` (a tool's question) or `job` (a job on a computer, `job`: where it runs).
  kind?: string;
  job?: Record<string, unknown>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

// Nothing listens to them any more: deleting them logs nothing.
export default defineCollection<CallFields>({ events: false });

export type Call = CallFields & { _id: string };
