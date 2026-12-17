/**
 * `computer.watch` `{ call }`: waits for a job's call (chat's `call`, kind
 * `job`; lib/job-call.ts) to end, then writes at home, as the system, how it
 * ended, and settles the call with that notice: `chat.call` wakes its agent,
 * for the person its turn worked for. Settling is conditional on the call
 * still owing, so however many waits end, it's told once. `{ id }`: a watch
 * from before calls (`jobWatch`), told as before (as its person) until none
 * is left; no new one is written.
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
import type { JobWatch } from "../collections/jobWatch.ts";
import { watchTimer } from "../lib/job-watch.ts";
import { callTimer, type JobOfCall } from "../lib/job-call.ts";
import type { Call } from "../../chat/contract.ts";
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
  // No `allow`: its timers call it, as the system. `{ call }`: a job's call (lib/job-call.ts);
  // `{ id }`: a watch from before calls (`jobWatch`), read until none is left.
  run: async (ctx, input: { id?: string; call?: string }) => {
    const system = ctx.as();
    if (input.call) return await watchCall(ctx, input.call);
    const watches = system.db.collection<JobWatch>("jobWatch");
    const watch = await watches.findOne({ _id: input.id });
    if (!watch) return { watching: false };
    const ended = await waitOn(
      ctx,
      watch,
      watch.job,
      () => ({ id: watch._id }),
      watchTimer(watch._id),
    );
    if (ended === "waiting") return { watching: true };
    if (ended === "gone") {
      await watches.deleteOne({ _id: watch._id });
      return { watching: false };
    }
    // Taken: whichever wait gets here first tells it, once; a job its agent stopped is gone.
    const { deletedCount } = await watches.deleteOne({ _id: watch._id });
    if (!deletedCount) return { watching: false };
    await tell(ctx, watch, ended.waited).catch(
      log(`telling ${watch.agent} that ${watch.name} ended`),
    );
    return { watching: false, told: true };
  },
});

/**
 * A job's call: once its job ends, the notice of how is written at home, by the system, and
 * the call settles with it, together and once (`chat.call` then wakes its agent, for whom its
 * turn worked). A call already settled (its agent stopped the job, or a stop ended its turn's
 * calls) isn't waited on.
 */
async function watchCall(ctx: Context, id: string) {
  const system = ctx.as();
  const call = await system.db.collection<Call>("call").findOne({ _id: id });
  const job = call?.job as JobOfCall | undefined;
  if (!call || !job || !call.pending.length) return { watching: false };
  const ended = await waitOn(ctx, job, job.id, () => ({ call: id }), callTimer(id));
  if (ended === "waiting") return { watching: true };
  const waited = ended === "gone" ? undefined : ended.waited;
  const outcome = !waited
    ? "unknown"
    : waited.job.stopped
    ? "stopped"
    : waited.job.exitCode === 0
    ? "succeeded"
    : "failed";
  const notice = `${id}:ended`;
  await system.transaction(async (tx) => {
    const { modifiedCount } = await tx.db.collection("call").updateOne(
      { _id: id, "pending.0": { $exists: true } },
      { $set: { pending: [], settledBy: notice, outcome } },
    );
    if (!modifiedCount) return;
    await tx.db.collection("message").insertOne({
      _id: notice,
      thread: call.thread,
      in: job.in,
      from: "system",
      to: [call.agent],
      text: noticeOf(job.name, job.id, waited),
      via: { kind: "job", name: job.name.slice(0, 120) },
      at: new Date().toISOString(),
    });
  });
  return { watching: false, told: true };
}

/**
 * Waits on a job a while: `waiting` (asked again later, or when its computer comes), `gone`
 * (its computer is, or it can't be asked as it is: it'd fail the same way again), or ended, with
 * how (none: the computer no longer has it).
 */
async function waitOn(
  ctx: Context,
  on: { computer: string; scope: JobWatch["scope"]; name: string },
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

/** Its agent, told in its chat, as the person it worked for. */
async function tell(ctx: Context, watch: JobWatch, waited?: JobsWaited | JobsLogs) {
  const person = ctx.as({
    kind: "person",
    id: watch.person,
    in: watch.in,
    ...(watch.origin ? { origin: watch.origin } : {}),
  });
  await person.call("chat.send", {
    thread: watch.thread,
    text: noticeOf(watch.name, watch.job, waited),
    to: [watch.agent],
    via: { kind: "job", name: watch.name.slice(0, 120) },
  });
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
