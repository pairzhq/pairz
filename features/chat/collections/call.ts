/**
 * Calls: one record for each message an agent's turn sent (`send_message`). Its id is the sent
 * message's, so a reply finds its call by what it replies to. It says which turn sent it, how its
 * result comes back (its mode), where (its home), and who still owes a reply. Trusted code's only.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CallFields {
  // The logical turn that sent it: it keeps its id across the waits it goes through.
  turn: string;
  agent: string;
  // Its home: the thread its turn works in, where the result goes.
  thread: string;
  // What the sender's turn answers, and how many agent messages in a row led to it.
  trigger: string;
  hops: number;
  // `await`: the turn stays parked until every reply is in. `notify`: it goes on, and the
  // replies, once all are in, start its next turn at home.
  mode: string;
  // Whose work it is: the person its turn worked for. What it wakes works for them again,
  // never for whoever answered.
  by?: { kind: string; id: string };
  // Everyone it was sent to, and those who still owe a reply.
  to: string[];
  pending: string[];
  // The last reply that came, which a woken turn answers; and how far agent messages in a row went.
  settledBy?: string;
  replyHops?: number;
  // Settled without waking anyone (an answer to a stop, or past the hop limit).
  silent?: boolean;
  // What it is, when it isn't a message: `job`, a job on a computer (`job`: where it runs, as the
  // computers feature has it). Its id is then the call's (`ToolContext.callId`), and what it
  // waits for is the job's id; it settles with the notice of how it ended (`settledBy`), and its
  // outcome: `succeeded`, `failed`, `stopped` or `unknown`.
  kind?: string;
  job?: {
    computer: string;
    id: string;
    name?: string;
    scope?: Record<string, unknown>;
    in?: string;
    origin?: Record<string, unknown>;
  };
  outcome?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

// Read by its id, and by its thread (who's owed a reply there; what a stopped turn started, of
// one agent or all); a job's, by its computer (what it comes back to). Kept until its chat is erased, as its message is.
export default defineCollection<CallFields>({
  indexes: [["thread", "agent"], ["kind", "job.computer"]],
});

export type Call = CallFields & { _id: string };
