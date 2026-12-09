/**
 * Jobs watched for their end (`computer.watch`): one an agent started in a
 * chat, for a person, its `_id` `<computer>:<job>` (lib/job-watch.ts). When
 * it ends, its agent is told there, as that person (as a routine's message
 * is theirs), and takes a turn; the watch goes. Only the feature's code
 * reads them.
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

export default defineCollection<JobWatchFields>({ indexes: [["computer"]] });

export type JobWatch = JobWatchFields & { _id: string };
