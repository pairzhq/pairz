/**
 * `computer.watch` `{ job }`: waits for a job its agent is told of
 * (collections/job.ts) to end, then has chat tell its agent at home, from
 * the system, how it ended (`chat.notice`, replying to the call that started
 * it): it wakes there, for whom its run worked. A job that ended already (or
 * was stopped: by its agent, or with its run) isn't waited on or told; the
 * notice is said once, however many waits end.
 *
 * Run by its timer: started with the job, and again each time its computer
 * comes (`computer.ready`), so a wait a computer going offline (or a deploy)
 * cut short is taken up again. The computer answers once the job ends, or
 * after a while with it still running (`jobs.wait`): then it's asked again
 * at once. A computer whose program is older, without that wait, is asked
 * how the job is each minute (`jobs.logs`). One that isn't connected isn't
 * asked. A job the computer no longer has (it stopped with the computer,
 * which started again, or its start's answer was lost) is told as unknown:
 * it's never started again.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import type { Job } from "../collections/job.ts";
import { jobTimer } from "../lib/job-call.ts";
import { failed } from "../lib/failed.ts";
import { type JobsLogs, type JobsWaited, WAIT_MS, WORK } from "../lib/workloads.ts";

/** How often a computer without `jobs.wait` is asked how a job is. */
const POLL_MS = 60_000;

/** How a call fails when its computer's connection goes, or the app's, while it waits. */
const LOST = new Set(["handler_failed", "connection_lost", "cancelled", "unavailable"]);

/** What of a job's output its agent is told: the end of each stream. */
const TAIL = 2_000;

const log = (what: string) => (error: unknown) =>
  console.error(`computers: ${what}:`, error instanceof Error ? error.message : error);

export default defineAction({
  // No `allow`: its timers call it, as the system.
  run: async (ctx, input: { job: string }) => {
    const jobs = ctx.as().db.collection<Job>("job");
    const job = await jobs.findOne({ _id: input.job });
    if (!job || job.ended) return { watching: false };
    const ended = await waitOn(ctx, job, job.id, () => ({ job: job._id }), jobTimer(job._id));
    if (ended === "waiting") return { watching: true };
    const waited = ended === "gone" ? undefined : ended.waited;
    const outcome = !waited
      ? "unknown"
      : waited.job.stopped
      ? "stopped"
      : waited.job.exitCode === 0
      ? "succeeded"
      : "failed";
    // Stopped while it waited (its agent stopped it, or a stop ended its run): nobody's told.
    if ((await jobs.findOne({ _id: job._id }))?.ended) return { watching: false };
    await ctx.call("chat.notice", {
      of: job._id,
      ...(job.call ? { replyTo: job.call } : {}),
      ...(job.run ? { run: job.run } : {}),
      agent: job.agent,
      thread: job.thread,
      in: job.in,
      hops: job.hops,
      ...(job.by ? { by: job.by } : {}),
      text: noticeOf(job.name, job.id, waited),
      via: { kind: "job", name: job.name.slice(0, 120) },
    });
    await jobs.updateOne({ _id: job._id, ended: { $exists: false } }, { $set: { ended: outcome } });
    return { watching: false, told: true };
  },
});

/**
 * Waits on a job a while: `waiting` (asked again later, or when its computer comes), `gone`
 * (its computer is, or it can't be asked as it is: it'd fail the same way again), or ended, with
 * how (none: the computer no longer has it).
 */
async function waitOn(
  ctx: Context,
  on: Pick<Job, "computer" | "scope" | "name">,
  job: string,
  input: () => Record<string, string>,
  timer: string,
): Promise<"waiting" | "gone" | { waited?: JobsWaited | JobsLogs }> {
  const system = ctx.as();
  const computer = await system.db.collection<Computer>("computer").findOne({ _id: on.computer });
  if (!computer) return "gone";
  // Not connected: watched again when it comes.
  if (!computer.online) return "waiting";
  const waits = (computer.info as { serves?: string[] } | undefined)?.serves
    ?.includes(WORK.jobsWait);
  const again = (ms: number) =>
    ctx.schedule("computer.watch", input(), { at: Date.now() + ms, id: timer });
  let answer: unknown;
  try {
    answer = waits
      ? await ctx.workers.call("computer", on.computer, WORK.jobsWait, {
        scope: on.scope,
        id: job,
        ms: WAIT_MS,
        tail: TAIL,
      })
      : await ctx.workers.call("computer", on.computer, WORK.jobsLogs, {
        scope: on.scope,
        id: job,
        tail: TAIL,
      });
  } catch (error) {
    const code = (error as { code?: string }).code;
    // Not connected: watched again when it comes. Its connection lost meanwhile (it went, or
    // the app's restarting): asked again in a minute, unless it comes back first. Anything else
    // is said, and asked again in a minute too.
    if (code === "offline") return "waiting";
    if (!LOST.has(code ?? "")) log(`waiting on ${on.name} (${job})`)(error);
    await again(POLL_MS);
    return "waiting";
  }
  const error = failed(answer);
  if (error && error.code !== "not_found") {
    log(`waiting on ${on.name} (${job})`)(error);
    return "gone";
  }
  const waited = error ? undefined : answer as JobsWaited | JobsLogs;
  if (waited?.job.running) {
    await again(waits ? 0 : POLL_MS);
    return "waiting";
  }
  return { waited };
}

/** What its agent is told: how it ended, how long it ran, and the end of what it wrote. */
function noticeOf(name: string, id: string, waited?: JobsWaited): string {
  const named = `Job "${name}" (${id})`;
  if (!waited) {
    return `${named} is no longer on the computer: it stopped with the computer, which went ` +
      "offline or started again, so how it ended isn't known.";
  }
  const { job, stdout, stderr } = waited;
  const ran = job.endedAt ? ` after ${took(job.startedAt, job.endedAt)}` : "";
  const how = job.stopped
    ? `${named} was stopped${ran}.`
    : `${named} ended${ran}, with exit code ${job.exitCode}.`;
  const shown = [
    stdout?.trim() ? `Its output ended with:\n${fenced(stdout)}` : "",
    stderr?.trim() ? `Its errors ended with:\n${fenced(stderr)}` : "",
  ].filter(Boolean);
  return [how, ...shown, shown.length ? "job_logs has the rest." : "It wrote nothing."]
    .join("\n\n");
}

/** Text in a fence that its own backticks can't close. */
const fenced = (text: string) => {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}\n${text.replace(/\n+$/, "")}\n${fence}`;
};

/** How long from `from` to `to`, as people say it: 45 s, 12 min, 2 h 5 min. */
function took(from: string, to: string): string {
  const s = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}
