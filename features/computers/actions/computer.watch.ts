/**
 * `computer.watch` `{ job }`: waits for a job its agent is told of
 * (collections/job.ts: one `start_job` started, or a command its `terminal`
 * left running) to end, then has chat tell its agent at home, from the
 * system, how it ended (`chat.notice`, replying to the call that started
 * it): it wakes there, for whom its run worked. A job that ended already (or
 * was stopped: by its agent, or with its run) isn't waited on or told, nor a
 * command whose end its agent saw itself (the computer's wait says so:
 * `seen`); the notice is said once, however many waits end.
 *
 * Run by its timer: started with the job, and again each time its computer
 * comes (`computer.ready`), so a wait a computer going offline (or a deploy)
 * cut short is taken up again. The computer answers once the job ends, or
 * after a while with it still running (`jobs.wait`, `terminal.wait`): then
 * it's asked again at once (a command, once at most: the terminal ends it
 * within that while). A computer whose program is older, without
 * `jobs.wait`, is asked how a job is each minute (`jobs.logs`); one without
 * the terminal's wait has no commands kept as jobs. One that isn't connected
 * isn't asked. A job the computer no longer has (it stopped with the
 * computer, which started again, or its start's answer was lost) is told as
 * unknown: it's never started again.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import type { Job } from "../collections/job.ts";
import { jobTimer } from "../lib/job-call.ts";
import { failed } from "../lib/failed.ts";
import {
  type JobsLogs,
  type JobsWaited,
  type TerminalWaited,
  WAIT_MS,
  WORK,
} from "../lib/workloads.ts";

/** How often a computer without `jobs.wait` is asked how a job is. */
const POLL_MS = 60_000;

/** How a call fails when its computer's connection goes, or the app's, while it waits. */
const LOST = new Set(["handler_failed", "connection_lost", "cancelled", "unavailable"]);

/** What of a job's output its agent is told: the end of each stream. */
const TAIL = 2_000;

const log = (what: string) => (error: unknown) =>
  console.error(`computers: ${what}:`, error instanceof Error ? error.message : error);

/** How it ended (collections/job.ts's `ended`), and what its agent is told: nothing, if it saw. */
type End = { outcome: string; text?: string };

export default defineAction({
  // No `allow`: its timers call it, as the system.
  run: async (ctx, input: { job: string }) => {
    const jobs = ctx.as().db.collection<Job>("job");
    const job = await jobs.findOne({ _id: input.job });
    if (!job || job.ended) return { watching: false };
    const ended = await waitOn(ctx, job);
    if (ended === "waiting") return { watching: true };
    const waited = ended === "gone" ? undefined : ended.waited;
    const { outcome, text } = job.kind === "terminal"
      ? commandEnd(job, waited as TerminalWaited | undefined)
      : jobEnd(job, waited as JobsWaited | JobsLogs | undefined);
    // Stopped while it waited (its agent stopped it, or a stop ended its run): nobody's told.
    // A command whose agent looks at it just after the wait answered (the computer saw no look
    // yet: `seen`) races this: it's told once more than it needed, which is harmless.
    if ((await jobs.findOne({ _id: job._id }))?.ended) return { watching: false };
    if (text) {
      await ctx.call("chat.notice", {
        of: job._id,
        ...(job.call ? { replyTo: job.call } : {}),
        ...(job.run ? { run: job.run } : {}),
        agent: job.agent,
        thread: job.thread,
        in: job.in,
        ...(job.trigger ? { trigger: job.trigger } : {}),
        hops: job.hops,
        ...(job.by ? { by: job.by } : {}),
        text,
        via: { kind: job.kind ?? "job", name: job.name.slice(0, 120) },
      });
    }
    await jobs.updateOne({ _id: job._id, ended: { $exists: false } }, { $set: { ended: outcome } });
    return { watching: false, told: !!text };
  },
});

/**
 * Waits on a job a while: `waiting` (asked again later, or when its computer comes), `gone`
 * (its computer is, or it can't be asked as it is: it'd fail the same way again), or ended, with
 * how (none: the computer no longer has it).
 */
async function waitOn(
  ctx: Context,
  job: Job,
): Promise<"waiting" | "gone" | { waited?: JobsWaited | JobsLogs | TerminalWaited }> {
  const system = ctx.as();
  const computer = await system.db.collection<Computer>("computer").findOne({ _id: job.computer });
  if (!computer) return "gone";
  // Not connected: watched again when it comes.
  if (!computer.online) return "waiting";
  const serves = (computer.info as { serves?: string[] } | undefined)?.serves ?? [];
  const terminal = job.kind === "terminal";
  // A command, on a program older than the terminal's wait (put back since): it went with the
  // program that ran it.
  if (terminal && !serves.includes(WORK.terminalWait)) return "gone";
  const waits = terminal || serves.includes(WORK.jobsWait);
  const [work, asked] = terminal
    ? [WORK.terminalWait, {
      scope: job.scope,
      ...(job.session ? { session: job.session } : {}),
      commandId: job.id,
      ms: WAIT_MS,
      tail: TAIL,
    }]
    : waits
    ? [WORK.jobsWait, { scope: job.scope, id: job.id, ms: WAIT_MS, tail: TAIL }]
    : [WORK.jobsLogs, { scope: job.scope, id: job.id, tail: TAIL }];
  const again = (ms: number) =>
    ctx.schedule("computer.watch", { job: job._id }, {
      at: Date.now() + ms,
      id: jobTimer(job._id),
    });
  let answer: unknown;
  try {
    answer = await ctx.workers.call("computer", job.computer, work, asked);
  } catch (error) {
    const code = (error as { code?: string }).code;
    // Not connected: watched again when it comes. Its connection lost meanwhile (it went, or
    // the app's restarting): asked again in a minute, unless it comes back first. Anything else
    // is said, and asked again in a minute too.
    if (code === "offline") return "waiting";
    if (!LOST.has(code ?? "")) log(`waiting on ${job.name} (${job.id})`)(error);
    await again(POLL_MS);
    return "waiting";
  }
  const error = failed(answer);
  if (error && error.code !== "not_found") {
    log(`waiting on ${job.name} (${job.id})`)(error);
    return "gone";
  }
  const waited = error ? undefined : answer as JobsWaited | JobsLogs | TerminalWaited;
  const running = waited && ("state" in waited ? waited.state === "running" : waited.job.running);
  if (running) {
    await again(waits ? 0 : POLL_MS);
    return "waiting";
  }
  return { waited };
}

/** How a job ended, and what its agent is told: how, how long it ran, and the end of what it wrote. */
function jobEnd(on: Job, waited?: JobsWaited): End {
  const named = `Job "${on.name}" (${on.id})`;
  if (!waited) {
    return {
      outcome: "unknown",
      text: `${named} is no longer on the computer: it stopped with the computer, which went ` +
        "offline or started again, so how it ended isn't known.",
    };
  }
  const { job, stdout, stderr } = waited;
  const ran = job.endedAt ? ` after ${took(job.startedAt, job.endedAt)}` : "";
  const how = job.stopped
    ? `${named} was stopped${ran}.`
    : `${named} ended${ran}, with exit code ${job.exitCode}.`;
  const shown = wrote(stdout, stderr);
  return {
    outcome: job.stopped ? "stopped" : job.exitCode === 0 ? "succeeded" : "failed",
    text: [how, ...shown, shown.length ? "job_logs has the rest." : "It wrote nothing."]
      .join("\n\n"),
  };
}

/**
 * How a command its terminal left running ended, and what its agent is told: as a job's end,
 * unless it saw the end itself (nothing).
 */
function commandEnd(on: Job, waited?: TerminalWaited): End {
  const named = `Command "${on.name}" (commandId ${on.id})`;
  if (waited?.state !== "ended") {
    return {
      outcome: "unknown",
      text: `${named} is no longer on the computer: its program started again since (or the ` +
        "command ended long ago), so how it ended isn't known.",
    };
  }
  const outcome = waited.how === "interrupted"
    ? "stopped"
    : waited.exitCode === 0
    ? "succeeded"
    : "failed";
  if (waited.seen) return { outcome };
  const ran = ` after ${took(waited.startedAt, waited.endedAt)}`;
  const how = waited.how === "interrupted"
    ? `${named} was interrupted${ran}.`
    : waited.how === "timed_out"
    ? `${named} timed out${ran}: the terminal stops a command that runs too long, or too long ` +
      "without output. Run long commands with start_job."
    : `${named} ${waited.how === "killed" ? "was killed" : "ended"}${ran}, with exit code ` +
      `${waited.exitCode}.`;
  const shown = wrote(waited.stdout, waited.stderr);
  const more = waited.stdoutTruncated || waited.stderrTruncated
    ? ["That's its end: terminal with its commandId has more, for a few minutes."]
    : [];
  return {
    outcome,
    text: [how, ...shown, ...(shown.length ? more : ["It wrote nothing."])].join("\n\n"),
  };
}

/** The end of what it wrote, as its agent is told it: each stream that has anything. */
const wrote = (stdout?: string, stderr?: string): string[] =>
  [
    stdout?.trim() ? `Its output ended with:\n${fenced(stdout)}` : "",
    stderr?.trim() ? `Its errors ended with:\n${fenced(stderr)}` : "",
  ].filter(Boolean);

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
