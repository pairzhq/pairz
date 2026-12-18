/**
 * A job an agent is told about is kept by the tool call that started it (collections/job.ts):
 * its id is the call's, and the job's own id comes from it (`jobIdOf`), so the server knows it
 * before the computer answers. A start asked again (its answer lost, its step retried) answers
 * the job it started (`JobsStartInput.id`), and nothing ever starts it again: a job the computer
 * doesn't have when it's looked for is told as unknown.
 */
import { createHash } from "node:crypto";

/** The job a call starts, as its id: `job-` and 12 hex digits, the same each time it's asked. */
export const jobIdOf = (callId: string, who: string): string =>
  `job-${createHash("sha256").update(`${callId}\n${who}`).digest("hex").slice(0, 12)}`;

/** Its timer's id (`computer.watch` `{ job }`). */
export const jobTimer = (job: string): string => `computer.watch:job:${job}`;
