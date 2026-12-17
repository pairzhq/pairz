/**
 * `start_job`: a command kept running in the background. One an agent starts
 * in its turn, for a person, is a call (chat's `call`, kind `job`; see
 * lib/job-call.ts): when it ends, the agent is told at home, by the system,
 * and takes a turn for that person (`computer.watch`). `notify: false`
 * starts one nobody's told of, and so does `keep: true`, one the computer
 * keeps running.
 *
 * Its id comes from the call, and the call is written before the computer
 * is asked: a start asked again answers the job it started, and an answer
 * lost on the way is found again by that id, or told as unknown. Nothing
 * starts it twice.
 */
import { principalOf } from "../../../../runtime/mod.ts";
import { tool, type ToolContext } from "../../../chat/contract.ts";
import { failed } from "../../lib/failed.ts";
import { callTimer, jobIdOf, type JobOfCall } from "../../lib/job-call.ts";
import { type Computer, on } from "../../lib/on.ts";
import type { Where } from "../../lib/where.ts";
import { type Job, WORK } from "../../lib/workloads.ts";

const NOTE = "You'll be told in this chat when it ends: end your turn rather than check on it.";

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
  run: async (input: {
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
    const told = notify !== false && !input.keep;
    // Its id is the call's, whether or not it's told (its who is its agent, as `on` has it): a
    // start asked again starts nothing.
    const id = ctx.callId ? jobIdOf(ctx.callId, `agent:${ctx.agent}`) : undefined;
    let call: Pick<JobOfCall, "computer" | "id"> | undefined;
    let known = false;
    try {
      const answer = await on(
        ctx,
        WORK.jobsStart,
        id ? { ...rest, id } : rest,
        { kind: "jobs", detail: input.command },
        {
          // Told, the call is written first, so a lost answer is still the agent's to hear.
          before: async (where) => {
            const written = told && id ? await register(ctx, input, where, id) : false;
            if (written) call = { computer: where.desk.computer, id: id! };
            // Written by an earlier attempt: that one may have started it, on a computer that
            // may since have forgotten it (restarted). Only the attempt that wrote the call
            // starts the job; this one looks it up (`computer.watch`), never starts it.
            if (written === "known") {
              known = true;
              throw KNOWN;
            }
          },
          after: (answer) => call ? started(ctx, call, answer) : Promise.resolve(answer),
        },
      );
      return answer;
    } catch (error) {
      if (known) {
        await watchFor(ctx, ctx.callId);
        return { id, note: NOTE };
      }
      // The computer may have started it, the answer lost: it's looked for, and told either way.
      if (call) await watchFor(ctx, ctx.callId);
      throw error;
    }
  },
});

/** Thrown to skip the start: its call was written by an earlier attempt. */
const KNOWN = new Error("known");

/**
 * Writes the job's call, when there's a turn to tell it in for a person: `new` if this attempt
 * wrote it (and so may start the job), `known` if one before did (it stays as it is), false if
 * it isn't told.
 */
async function register(
  ctx: ToolContext,
  input: { command: string; name?: string },
  where: Where,
  id: string,
): Promise<"new" | "known" | false> {
  const person = principalOf(ctx.actor);
  if (!ctx.ask || !ctx.turn || person?.kind !== "person") return false;
  const origin = person.origin && typeof person.origin === "object" ? person.origin : undefined;
  const job: JobOfCall = {
    computer: where.desk.computer,
    id,
    name: (input.name || input.command).slice(0, 200),
    scope: where.scope,
    in: ctx.in ?? where.scope.space,
    ...(origin ? { origin: origin as Record<string, unknown> } : {}),
  };
  const { upsertedCount } = await ctx.as().db.collection("call").updateOne({ _id: ctx.callId }, {
    $setOnInsert: {
      kind: "job",
      job,
      turn: ctx.turn,
      agent: ctx.agent,
      thread: ctx.thread,
      trigger: ctx.trigger,
      hops: ctx.hops ?? 0,
      mode: "notify",
      by: { kind: person.kind, id: person.id },
      to: [id],
      pending: [id],
      at: new Date().toISOString(),
    },
  }, { upsert: true });
  return upsertedCount ? "new" : "known";
}

/**
 * The computer's answer to a told start. It started: it's watched, and its answer says it'll be
 * told (a computer older than chosen ids named it itself: the call takes that). Refused (a bad
 * input, not the computer's to start): nothing runs, and the call goes.
 */
async function started(
  ctx: ToolContext,
  call: Pick<JobOfCall, "computer" | "id">,
  answer: unknown,
): Promise<unknown> {
  const calls = ctx.as().db.collection("call");
  const job = answer as Partial<Job> | null;
  if (failed(answer) || !job || typeof job.id !== "string") {
    await calls.deleteOne({ _id: ctx.callId, "pending.0": call.id });
    return answer;
  }
  if (job.id !== call.id) {
    await calls.updateOne({ _id: ctx.callId, "pending.0": call.id }, {
      $set: { "job.id": job.id, to: [job.id], pending: [job.id] },
    });
  }
  await watchFor(ctx, ctx.callId);
  return { ...job, note: NOTE };
}

/** Its end is waited for (`computer.watch`), from now. */
const watchFor = (ctx: ToolContext, call: string) =>
  ctx.as().schedule("computer.watch", { call }, { at: Date.now(), id: callTimer(call) });
