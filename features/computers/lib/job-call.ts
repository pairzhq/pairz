/**
 * A job an agent is told about is a call (chat's `call`, kind `job`): its id is the tool call's,
 * and the job's own id comes from it (`jobIdOf`), so the server knows it before the computer
 * answers. A start asked again (its answer lost, its step retried) answers the job it started
 * (`JobsStartInput.id`), and nothing ever starts it again: a job the computer doesn't have when
 * it's looked for is told as unknown.
 */
import { createHash } from "node:crypto";
import type { Scope } from "./workloads.ts";

/** The job a call starts, as its id: `job-` and 12 hex digits, the same each time it's asked. */
export const jobIdOf = (callId: string, who: string): string =>
  `job-${createHash("sha256").update(`${callId}\n${who}`).digest("hex").slice(0, 12)}`;

/** Its timer's id (`computer.watch` `{ call }`). */
export const callTimer = (call: string): string => `computer.watch:call:${call}`;

/** Where a call's job is, as the call keeps it (`call.job`). */
export type JobOfCall = {
  computer: string;
  id: string;
  name: string;
  scope: Scope;
  // The space it was started for, and what set the work going (a routine), when something did.
  in: string;
  origin?: Record<string, unknown>;
};
