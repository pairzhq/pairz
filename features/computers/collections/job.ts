/**
 * Jobs an agent's run started that its agent is told of when they end
 * (`computer.watch`): one `start_job` started (lib/job-call.ts), or a
 * command its `terminal` left running (`kind: "terminal"`). Its `_id` is the
 * tool call's: a job's own id on the computer comes from it, and a
 * command's is the computer's `commandId`. It keeps where the job runs and
 * where its agent is told: at home (its run's thread), from the system,
 * replying to the call, for whom its run worked (chat's `chat.notice`).
 * Once it ended (or was stopped: by its agent, or with the run that started
 * it) it says how, and nobody's told again, nor when its agent saw a
 * command end itself; it stays, so a start asked again answers the job it
 * started. Only the feature's code reads them.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface JobFields {
  // A command in the agent's terminal (`terminal`), else a job (`start_job`).
  kind?: "terminal";
  // Where it runs: the computer, its id there (a command's commandId), what it's called (its
  // name, else its command), and its scope there (space, folder and whose: `agent:<name>`).
  computer: string;
  id: string;
  name: string;
  scope: { space: string; folder: string; who: string; [field: string]: unknown };
  // A command's shell session there (the thread its run worked in), when it was sent with one.
  session?: string;
  // The space it was started for.
  in: string;
  // Who's told: the agent, at home (the thread its run works in), the run and the tool call that
  // started it, what that run answers, its hops, and whom it worked for (with what set that work
  // going).
  agent: string;
  thread: string;
  run?: string;
  call?: string;
  trigger?: string;
  hops: number;
  by?: { kind: string; id: string; [field: string]: unknown };
  // How it ended, once it did: succeeded, failed, stopped, unknown, or cancelled (its run was
  // stopped). Nobody's told after.
  ended?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<JobFields>({ indexes: [["computer"], ["run"]] });

export type Job = JobFields & { _id: string };
