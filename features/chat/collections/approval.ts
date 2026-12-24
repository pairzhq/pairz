/**
 * What an agent's work waits on a person's answer for: a command on a
 * computer, a post into a space not everyone of its own sees, its answer going
 * back where work was handed over from. Who answers (`owner`): the person
 * the agent works for (`for`), or whom the asking feature says (a computer's
 * owner). They answer with `chat.approve`, only as the ask allows
 * (`answers`): what a kind of ask may be answered with is its asker's to
 * say (a share is never allowed always). Asked in an agent's turn, it's that
 * call's own (`call`), and the turn waits for the answer to its question.
 * What's asked about (`on`) is what a yes is for: a computer's desk; the
 * place a share goes. The feature that asks adds what it needs of its own
 * (computers: `computer`).
 */
import { defineCollection, people } from "../../../runtime/mod.ts";

/**
 * Every answer there is: yes this once, in this conversation, whenever what
 * set it going runs (`origin`), always, or no; and, for an answer handed
 * back, post it here, or send it to the asker alone.
 */
export const ANSWERS = ["once", "thread", "origin", "always", "deny", "here", "me"] as const;
export type Answer = typeof ANSWERS[number];

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ApprovalFields {
  // Who answers.
  owner: string;
  // Whom the agent works for.
  for: string;
  // Whom it works for is in the org as platform staff (their actor is marked `staff`): an answer
  // someone else gives goes on as theirs, as staff.
  staff?: boolean;
  agent: string;
  // The conversation it's asked in, where it shows.
  thread: string;
  // The thread's space, so it shows where the conversation does.
  in?: string;
  // What kind: a computer's `terminal`, `jobs`, `writes`, `publish`, `destroy`; a `share`; `back`.
  work: string;
  // What a yes is for: a desk; a place (a space, a conversation: `thread:<id>`).
  on: string;
  // What exactly: the command, the file; where it'd go. A yes once is for this.
  detail: string;
  // What it would do, as its person reads it, in the asking feature's words ("run df -h on
  // laptop"). Chat's own kinds (a share, an answer handed back) keep none: views say them from
  // where (`on`, `name`) in the reader's words.
  text?: string;
  // What a yes beyond this once lets, likewise: "run commands on laptop".
  covers?: string;
  // What a yes lets, as the agent is told it: "run this on their computer". Asked in a turn, the
  // agent reads it when the answer isn't a yes.
  doing?: string;
  // Where, as it's shown: the computer's name; the place a share goes.
  name?: string;
  // How many people would see it (a share).
  /** @integer */
  people?: number;
  // What it would write or say, shortly (a file's first lines, a change, a post).
  preview?: string;
  // The answers it takes, in the order they're offered.
  answers: Answer[];
  // What set the agent going, when it wasn't a person there (chat's `Origin`).
  origin?: {
    kind: string;
    id: string;
    name: string;
    /** @integer */
    rev: number;
    path?: string;
    [field: string]: unknown;
  };
  // What led to the work that asks (the runtime's `ledBy`): its answer goes on as part of it.
  routines?: string[];
  byEvent?: boolean;
  // What that work is held to, when an agent from outside is behind it: its answer goes on so.
  outside?: { integrations: string[]; [field: string]: unknown };
  // Asked by a tool a routine runs with no agent: its run, which goes on once it's answered
  // (`approval.answered`). `agent` is then the routine's key, and `origin` says its name.
  run?: string;
  // Asked in an agent's turn: the call that asked (its `callId`: on a yes it runs again, as
  // `<callId>:again`), and its question, the agent's message the answer replies to.
  call?: string;
  question?: string;
  // An answer handed back (`back`): the answer, where it was written, waiting to go.
  reply?: string;
  status: "pending" | "allowed" | "denied";
  // How it was answered.
  grant?: Answer;
  at: string;
  decided?: string;
  // Open: the asking feature adds what it needs of its own (computers: `computer`).
  [field: string]: unknown;
}

export default defineCollection<ApprovalFields>({
  indexes: [["owner", "status"], ["thread", "at"], ["call"], ["on"]],
  queries: {
    /** What agents wait on the asker for, oldest first. */
    pending: {
      description: "What agents wait on the asker for, oldest first",
      allow: people,
      run: (approvals) => approvals.find({ status: "pending" }, { sort: { at: 1 } }),
    },
  },
});

export type Approval = ApprovalFields & { _id: string };

/**
 * The fields every ask has; anything else on one is its asking feature's own. ApprovalFields'
 * named fields, spelled out (tests/limits.test.ts keeps them alike).
 */
export const ASKED = new Set([
  "_id",
  "owner",
  "for",
  "staff",
  "agent",
  "thread",
  "in",
  "work",
  "on",
  "detail",
  "text",
  "covers",
  "doing",
  "name",
  "people",
  "preview",
  "answers",
  "origin",
  "routines",
  "byEvent",
  "outside",
  "run",
  "call",
  "question",
  "reply",
  "status",
  "grant",
  "at",
  "decided",
]);
