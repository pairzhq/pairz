/**
 * `terminal`: a command in the agent's own shell on its person's computer,
 * in the space's folder; running commands waits for a yes, unless it's been
 * given (see lib/ask.ts).
 */
import { tool } from "../../../chat/contract.ts";
import { type Computer, on } from "../../lib/on.ts";
import { WORK } from "../../lib/workloads.ts";

export default tool({
  description: "Runs a command in your own shell on your person's computer, in this space's " +
    "folder: bash on macOS and Linux, PowerShell on Windows (your context says which this " +
    "computer has). Give it in command. Your working directory and environment persist " +
    'between calls. It answers within about a second: if the command is still "running", ' +
    "call again with its commandId to see more, with its commandId and stdin to answer a " +
    "prompt, or with its commandId and operation interrupt to stop it. For servers and other " +
    "long-running commands (a long build, a test suite), use start_job instead: you're told in " +
    "the chat when it ends.",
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
    const { command, ...rest } = input;
    if (command && rest.commandId === undefined) {
      return on(ctx, WORK.terminal, { ...rest, stdin: command }, {
        kind: "terminal",
        detail: command,
      });
    }
    return on(ctx, WORK.terminal, rest.operation ? rest : { stdin: "", ...rest });
  },
});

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
