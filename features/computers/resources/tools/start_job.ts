/**
 * `start_job`: a command kept running in the background. One an agent starts
 * in a chat, for a person, is watched (`jobWatch`, `computer.watch`): when
 * it ends, the agent is told there and takes a turn; `notify: false` starts
 * one nobody's told of, and so does `keep: true`, one the computer keeps
 * running.
 */
import { principalOf } from "../../../../runtime/mod.ts";
import { tool, type ToolContext } from "../../../chat/contract.ts";
import type { JobWatch } from "../../collections/jobWatch.ts";
import { watchOf, watchTimer } from "../../lib/job-watch.ts";
import { type Computer, on } from "../../lib/on.ts";
import type { Where } from "../../lib/where.ts";
import { type Job, WORK } from "../../lib/workloads.ts";

export default tool({
  description:
    "Starts a command that keeps running in the background (a dev server, a watcher, a " +
    "long build), in this space's folder, in the terminal's shell (bash, or PowerShell on " +
    "Windows), with the space's environment (your context names it). Read its output with " +
    "job_logs; stop it with stop_job. When it ends (or someone else stops it), you're told in " +
    "this chat, with how it ended and the end of its output, and you take a turn then: don't " +
    "check on it with list_jobs or job_logs to see whether it's done. Say what you're waiting " +
    "for and end your turn. notify false: you aren't told (a server you'll stop yourself). " +
    "keep true: the computer keeps it running, started again if it ends and when the " +
    "computer starts (a server to publish); you aren't told when it ends.",
  run: (input: {
    /** @minLength 1 */
    command: string;
    name?: string;
    /** Environment variables for this job, over the space's (names to values). */
    env?: Record<string, string>;
    /** False: you aren't told in this chat when it ends. */
    notify?: boolean;
    /** True: kept running, started again when it ends and when the computer starts. */
    keep?: boolean;
    computer?: Computer;
  }, ctx) => {
    const { notify, ...rest } = input;
    return on(ctx, WORK.jobsStart, rest, { kind: "jobs", detail: input.command }, {
      after: (answer, where) =>
        notify === false || input.keep ? Promise.resolve(answer) : watch(ctx, answer, where),
    });
  },
});

/**
 * A job an agent started (the computer's answer) is watched, when there's a
 * turn to tell it in (a chat, not a model outside) for a person: its answer
 * says it'll be told. Anything else (a refusal, a failure) answers as it is.
 */
async function watch(ctx: ToolContext, answer: unknown, where: Where): Promise<unknown> {
  const job = answer as Partial<Job> | null;
  const person = principalOf(ctx.actor);
  if (
    !ctx.ask || person?.kind !== "person" || !job || typeof job.id !== "string" || !job.running
  ) {
    return answer;
  }
  const computer = where.desk.computer;
  const id = watchOf(computer, job.id);
  const origin = person.origin && typeof person.origin === "object" ? person.origin : undefined;
  const system = ctx.as();
  const watch: Omit<JobWatch, "_id"> = {
    computer,
    job: job.id,
    name: (job.name && job.name !== job.id ? job.name : job.command ?? job.id).slice(0, 200),
    scope: where.scope,
    thread: ctx.thread,
    in: ctx.in ?? where.scope.space,
    agent: ctx.agent,
    person: person.id,
    ...(origin ? { origin: origin as Record<string, unknown> } : {}),
    at: new Date().toISOString(),
  };
  await system.db.collection("jobWatch").replaceOne({ _id: id }, watch, { upsert: true });
  await system.schedule("computer.watch", { id }, { at: Date.now(), id: watchTimer(id) });
  return {
    ...job,
    note: "You'll be told in this chat when it ends: end your turn rather than check on it.",
  };
}
