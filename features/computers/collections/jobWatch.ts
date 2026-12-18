/**
 * Jobs watched for their end, as releases before 1.0.0-rc.106 kept those
 * started before calls: its `_id` `<computer>:<job>`. Nothing writes them
 * now: a job its agent is told of is a `job`. They're here only for the
 * migration that takes them into jobs, once, and deletes them
 * (`computer.upgradeJobs`). The collection goes in a later release.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface JobWatchFields {
  computer: string;
  // The job's id on the computer, and what it's called (its name, else its command).
  job: string;
  name: string;
  // Where the job is on the computer: its space, folder and whose (`agent:<name>`).
  scope: { space: string; folder: string; who: string; [field: string]: unknown };
  // The chat it was started in (in space `in`), and the agent that started it.
  thread: string;
  in: string;
  agent: string;
  // Whom the agent worked for; what set that work going (a routine), when something did.
  person: string;
  origin?: Record<string, unknown>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

// Nothing listens to them any more: deleting them logs nothing.
export default defineCollection<JobWatchFields>({ events: false });

export type JobWatch = JobWatchFields & { _id: string };
