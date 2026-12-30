/**
 * `terminal`: a command in the agent's own shell on its person's computer,
 * in the space's folder; running commands waits for a yes, unless it's been
 * given (see lib/ask.ts).
 *
 * A command still running when its call answers is kept as a job of the
 * agent's run (collections/job.ts, `kind: "terminal"`, by the tool call),
 * when the run is for a person: watched as `start_job`'s jobs are
 * (`computer.watch`, on the computer's wait for a command's end), its end
 * comes back as a notice to the agent at home, from the system, replying to
 * the call. Meanwhile the agent still looks at it, types into it or
 * interrupts it by its commandId. It isn't told what it saw itself: an end a
 * later call answered, or one it interrupted (the computer's wait says so).
 * A stop of its run interrupts it (`computers.stopped`). A command done
 * within its first answer, the common case, writes nothing.
 *
 * Limit: on a computer whose program is older than that wait (its info
 * doesn't list `computer.terminal.wait`), the terminal answers as it always
 * has: no job is kept, its answer has no note, and nobody's told when a
 * command ends, so the agent looks by commandId. The app offers such a
 * computer its newer program as it connects.
 */
import { principalOf } from "../../../../runtime/mod.ts";
import { tool, type ToolContext, workingFor } from "../../../chat/contract.ts";
import type { Job } from "../../collections/job.ts";
import { failed } from "../../lib/failed.ts";
import { jobTimer } from "../../lib/job-call.ts";
import { type Computer, on } from "../../lib/on.ts";
import type { Where } from "../../lib/where.ts";
import { type TerminalResult, WORK } from "../../lib/workloads.ts";

const NOTE = "You'll be told in this chat when it ends: go on with other work, or end your " +
  "turn, rather than check on it.";

export default tool({
  outside: false,
  literal: ["command", "stdin"],
  // Used most turns: offered as itself even where tools are many (chat's toolSearch).
  always: true,
  description: "Runs a command in your own shell on your person's computer, in this space's " +
    "folder: bash on macOS and Linux, PowerShell on Windows (your context says which this " +
    "computer has). Give it in command. Your working directory and environment persist " +
    'between calls. It answers within about a second. A command still "running" then goes ' +
    "on, and you're told in this chat when it ends (its answer says so): don't call again " +
    "only to see whether it's done. Meanwhile, call with its commandId to see more, with its " +
    "commandId and stdin to answer a prompt, or with its commandId and operation interrupt to " +
    "stop it. For servers and other commands that should keep running, use start_job.",
  run: (input: {
    /** The command to run. */
    command?: string;
    /** A running command's, to see more of it, answer it or stop it. */
    commandId?: string;
    /** Input for the running command (with its commandId). */
    stdin?: string;
    operation?: "interrupt";
    computer?: Computer;
  }, ctx) => {
    const wrong = misused(input);
    if (wrong) return `Error: nothing ran: ${wrong}`;
    // The computer's shell takes a new command as its input, as its program always has; seeing
    // more of a running one is typing nothing into it.
    // Its shell is its run's thread's (a subthread is its own): another run of it, in another
    // thread, has its own, and can't see or type into this one's commands.
    const { command, ...given } = input;
    const rest = { ...given, ...(ctx.thread ? { session: ctx.thread } : {}) };
    if (command && rest.commandId === undefined) {
      return on(ctx, WORK.terminal, { ...rest, stdin: command }, {
        kind: "terminal",
        detail: command,
      }, { after: (answer, where) => running(ctx, command, answer, where) });
    }
    return on(ctx, WORK.terminal, rest.operation ? rest : { stdin: "", ...rest });
  },
});

/**
 * A new command's answer. Still running, in an agent's run for a person, on a computer that
 * waits for a command's end: kept as the run's job, by this call, and watched from now; its
 * answer says it'll be told. Anything else is answered as the computer said it.
 */
async function running(
  ctx: ToolContext,
  command: string,
  answer: unknown,
  where: Where,
): Promise<unknown> {
  const result = answer as Partial<TerminalResult> | null;
  if (failed(answer) || result?.state !== "running" || typeof result.commandId !== "string") {
    return answer;
  }
  // Told in an agent's run (a turn to tell it in) for a person, by a program that can wait.
  const serves = (where.desk.info as { serves?: string[] } | undefined)?.serves ?? [];
  if (!ctx.turn || principalOf(ctx.actor)?.kind !== "person") return answer;
  if (!serves.includes(WORK.terminalWait)) return answer;
  const by = workingFor(ctx.actor);
  const job: Omit<Job, "_id"> = {
    kind: "terminal",
    computer: where.desk.computer,
    id: result.commandId,
    name: command.slice(0, 200),
    scope: where.scope,
    ...(ctx.thread ? { session: ctx.thread } : {}),
    in: ctx.in ?? where.scope.space,
    agent: ctx.agent,
    thread: ctx.thread,
    run: ctx.turn,
    call: ctx.callId,
    trigger: ctx.trigger,
    hops: ctx.hops ?? 0,
    ...(by ? { by: by as Job["by"] } : {}),
    at: new Date().toISOString(),
  };
  const system = ctx.as();
  // A call run again (cut short) ran its command again: its job is the command it ran last.
  await system.db.collection("job").updateOne({ _id: ctx.callId }, { $set: job }, {
    upsert: true,
  });
  await system.schedule("computer.watch", { job: ctx.callId }, {
    at: Date.now(),
    id: jobTimer(ctx.callId),
  });
  return { ...result, note: NOTE };
}

/**
 * Why a terminal call can't run as given, else undefined. A call it can't
 * read is refused with what to give instead, never answered with an empty
 * success: a model that sent the command under another name would think it
 * ran.
 */
function misused(input: Record<string, unknown>): string | undefined {
  const known = ["command", "commandId", "stdin", "operation", "computer"];
  const other = Object.keys(input).filter((key) => !known.includes(key));
  if (other.length) {
    return `terminal takes no ${other.join(" or ")}. Give a new command in command; for a ` +
      "running one, its commandId, with stdin to answer it or operation interrupt to stop it.";
  }
  // A running one's commandId with a blank command reads as looking at it.
  if (
    input.command !== undefined && input.commandId !== undefined && String(input.command).trim()
  ) {
    return "command starts a new command; for the running one, give only its commandId to see " +
      "more of it, with stdin to type into it, or with operation interrupt to stop it.";
  }
  if (input.commandId !== undefined) return undefined;
  if (input.command !== undefined) {
    return String(input.command).trim() ? undefined : "command is empty.";
  }
  return input.stdin !== undefined
    ? "stdin answers a running command, with its commandId. Give a new command in command."
    : "give the command to run in command.";
}
