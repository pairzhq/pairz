/**
 * Shells, one per space's folder, who and session (sandbox-lite's terminal):
 * an agent's session is the thread its run works in, so two runs of it in two
 * threads (a subthread is one of its own) never share a shell. A command
 * answers within about a second with what it wrote, running or done; with its
 * `commandId`, an empty `stdin` polls for more, other `stdin` goes to it, and
 * `interrupt` stops it (SIGINT, then SIGKILL after a grace). A new command
 * (`stdin` without a `commandId`) while the shell runs one is refused
 * (`busy`), never typed into it: whoever sent it may not be who started it. Each shell
 * keeps its working directory, environment and history while it lives, and
 * goes after 30 minutes unused. A wait (`computer.terminal.wait`) answers
 * once a command ends, with how, the end of what it wrote, and whether its
 * who saw it end already (`seen`).
 *
 * A shell is this computer's (bash, or PowerShell on Windows: see shell.ts),
 * running each command's script as it's sent its id: commands can be
 * megabytes, and a command reading stdin reads what's sent to it, not the
 * next command. After each, it marks stdout and stderr, so both are drained
 * before it's done.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { constants, tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { setInterval } from "node:timers";
import {
  type TerminalInput,
  type TerminalResult,
  type TerminalWaited,
  type TerminalWaitInput,
  WAIT_MS,
} from "../../workloads.ts";
import { fail } from "./answer.ts";
import type { Spaces } from "./spaces.ts";
import { childEnv, exitCode, givenEnv, OWN, signalGroup } from "./processes.ts";
import { newlines, scriptExtension, type Shell as Program, shellArgs } from "./shell.ts";

export type ShellLimits = {
  /** The longest an answer waits for its command (a command done sooner answers at once). */
  yieldMs?: number;
  /** A command with no input or output this long times out. */
  idleMs?: number;
  /** A command running this long times out. */
  runtimeMs?: number;
  /** The end of each stream kept (an answer past it drops older output, and says so). */
  outputChars?: number;
  /** After a signal, how long until SIGKILL. */
  killGraceMs?: number;
  /** Finished commands kept for polls, and for how long. */
  retainedCommands?: number;
  retentionMs?: number;
  /** A shell unused this long goes. */
  shellIdleMs?: number;
};

type Shell = {
  key: string;
  /** Its space's folder (a real path). */
  folder: string;
  child: ChildProcess;
  /** Marks this shell's markers. */
  token: string;
  /** Where its command scripts go, outside the space's folder. */
  directory: string;
  active?: Command;
  dead: boolean;
  /** Its working directory after the last command. */
  cwd: string;
  lastUsed: number;
  drained: Promise<void>;
};

type Stream = "stdout" | "stderr";

type Command = {
  id: string;
  owner: string;
  shell: Shell;
  /** The end of what it wrote to each stream (`outputChars` at most), answered or not. */
  stdout: string;
  stderr: string;
  /** How much it wrote to each stream, and how much of that the terminal's answers covered. */
  written: Record<Stream, number>;
  answered: Record<Stream, number>;
  exitCode: number | null;
  running: boolean;
  timedOut: boolean;
  interrupted?: boolean;
  /** Terminal answers waiting on it now: one that's waiting as it ends says so. */
  answering: number;
  /**
   * Its who saw it end: a terminal answer said it had (or was waiting as it did), or they
   * interrupted it. A wait says so, so whoever watches it tells them nothing they know.
   */
  seen?: true;
  lastActivity: number;
  started: number;
  ended?: number;
  markers: number;
  script: string;
  timer?: ReturnType<typeof setInterval>;
  killTimer?: ReturnType<typeof setTimeout>;
  waiters: Set<() => void>;
};

/** Where a shell is, relative to its space's folder (absolute when it's outside it). */
function where(folder: string, cwd: string) {
  const path = relative(folder, cwd);
  if (!path) return ".";
  if (path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path)) return cwd;
  // With "/" between its parts, as everywhere in the contract (Windows' paths too).
  return path.split(sep).join("/");
}

/** Signals' numbers: a command one ended exits 128 and its number (bash's `$?`, `exitCode`'s). */
const SIGNALS = new Set<number>(Object.values(constants.signals));

/** How a command ended (`TerminalWaited`'s `how`). */
function how(command: Command): "exited" | "killed" | "interrupted" | "timed_out" {
  if (command.interrupted) return "interrupted";
  if (command.timedOut) return "timed_out";
  const code = command.exitCode ?? 0;
  return code > 128 && SIGNALS.has(code - 128) ? "killed" : "exited";
}

/** What a stream wrote since the terminal's last answer (its end, past what's kept), now answered. */
function unread(command: Command, stream: Stream) {
  const count = command.written[stream] - command.answered[stream];
  command.answered[stream] = command.written[stream];
  const kept = command[stream];
  return { text: count ? kept.slice(-count) : "", truncated: count > kept.length };
}

/**
 * The shells of every space on this computer, each a `program` (bash, or
 * PowerShell); `base` is what their environment has over the person's (a
 * cloud computer's home: homeEnv).
 */
export function createShells(
  spaces: Spaces,
  program: Program,
  limits: ShellLimits = {},
  base?: Record<string, string>,
) {
  const yieldMs = limits.yieldMs ?? 1000;
  const idleMs = limits.idleMs ?? 5 * 60_000;
  const runtimeMs = limits.runtimeMs ?? 10 * 60_000;
  const outputChars = limits.outputChars ?? 64 * 1024;
  const killGraceMs = limits.killGraceMs ?? 1000;
  const retainedCommands = limits.retainedCommands ?? 32;
  const retentionMs = limits.retentionMs ?? 10 * 60_000;
  const shellIdleMs = limits.shellIdleMs ?? 30 * 60_000;
  const commands = new Map<string, Command>();
  const shells = new Map<string, Shell>();
  const opening = new Map<string, Promise<Shell>>();
  const starting = new Set<string>();
  let closed = false;

  function finish(command: Command, code: number) {
    if (!command.running) return;
    command.running = false;
    command.exitCode = code;
    command.ended = Date.now();
    clearInterval(command.timer);
    clearTimeout(command.killTimer);
    if (command.shell.active === command) command.shell.active = undefined;
    command.shell.lastUsed = Date.now();
    void rm(command.script, { force: true }).catch(() => {});
    // Set before anyone's woken: a wait woken with a terminal answer says it was seen, whichever
    // of them answers first.
    if (command.answering) command.seen = true;
    for (const wake of command.waiters) wake();
    prune();
  }

  /** Finished commands go after a while, or when too many are kept. */
  function prune() {
    const done = [...commands.values()].filter((c) => !c.running);
    let kept = done.length;
    for (const command of done) {
      if (Date.now() - command.ended! > retentionMs || kept > retainedCommands) {
        commands.delete(command.id);
        kept--;
      }
    }
  }

  function append(shell: Shell, stream: Stream, text: string) {
    const command = shell.active;
    if (!command || !text) return;
    command.lastActivity = Date.now();
    command[stream] = (command[stream] + text).slice(-outputChars);
    command.written[stream] += text.length;
  }

  /** Reads a stream, taking out this shell's markers. */
  function pump(shell: Shell, stream: Stream) {
    const prefix = `\x1e${shell.token}:`;
    let pending = "";
    const lines = newlines(program);
    const readable = shell.child[stream]!;
    readable.setEncoding("utf8");
    readable.on("data", (chunk: string) => {
      pending += lines.text(chunk);
      while (pending) {
        const start = pending.indexOf(prefix);
        if (start < 0) {
          // Keep what may be the start of a marker.
          let keep = Math.min(prefix.length - 1, pending.length);
          while (keep && !pending.endsWith(prefix.slice(0, keep))) keep--;
          append(shell, stream, pending.slice(0, pending.length - keep));
          pending = pending.slice(pending.length - keep);
          break;
        }
        append(shell, stream, pending.slice(0, start));
        pending = pending.slice(start);
        const end = pending.indexOf("\x1f", prefix.length);
        if (end < 0) break;
        const [id, code, ...cwd] = pending.slice(prefix.length, end).split(":");
        pending = pending.slice(end + 1);
        const command = shell.active;
        if (command?.id !== id) continue;
        if (stream === "stdout" && cwd.join(":")) shell.cwd = cwd.join(":");
        if (++command.markers === 2) finish(command, Number(code));
      }
    });
    readable.on("end", () => append(shell, stream, pending + lines.end()));
    readable.on("error", () => {});
  }

  async function open(
    key: string,
    folder: string,
    env?: Record<string, string>,
  ): Promise<Shell> {
    const directory = await mkdtemp(join(tmpdir(), "pairz-shell-"));
    const token = randomBytes(8).toString("hex");
    const child = spawn(program.path, shellArgs(program, directory, token), {
      cwd: folder,
      env: childEnv({ ...base, ...env }),
      stdio: ["pipe", "pipe", "pipe"],
      // Its own process group (see processes.ts): signals reach everything a command starts.
      ...OWN,
    });
    const shell: Shell = {
      key,
      folder,
      child,
      token,
      directory,
      dead: false,
      cwd: folder,
      lastUsed: Date.now(),
      drained: Promise.resolve(),
    };
    child.stdin!.on("error", () => {});
    pump(shell, "stdout");
    pump(shell, "stderr");
    shell.drained = new Promise<void>((resolve) => {
      let done = false;
      const end = (code: number) => {
        if (done) return;
        done = true;
        shell.dead = true;
        if (shell.active) finish(shell.active, code);
        if (shells.get(key) === shell) shells.delete(key);
        void rm(directory, { recursive: true, force: true }).catch(() => {}).then(() => resolve());
      };
      child.on("error", (error) => {
        append(shell, "stderr", `${error.message}\n`);
        end(127);
      });
      // What a command left running keeps the pipes open: it goes with its shell.
      child.on("exit", () => {
        shell.dead = true;
        signalGroup(child.pid, "SIGKILL");
      });
      child.on("close", (code, signal) => end(exitCode(code, signal)));
    });
    return shell;
  }

  /** This key's shell, opened if it has none (or its last one ended), with `env` when it opens. */
  async function shellOf(key: string, folder: string, env?: Record<string, string>) {
    const shell = shells.get(key);
    if (shell && !shell.dead) return shell;
    let pending = opening.get(key);
    if (!pending) {
      pending = open(key, folder, env).then((value) => {
        shells.set(key, value);
        return value;
      }).finally(() => opening.delete(key));
      opening.set(key, pending);
    }
    return await pending;
  }

  /** Stops a command: SIGINT (an interrupt) or SIGTERM (a timeout), then SIGKILL. */
  function stop(command: Command, timeout: boolean) {
    if (!command.running) return false;
    if (timeout) command.timedOut = true;
    const pid = command.shell.child.pid;
    const sent = signalGroup(pid, timeout ? "SIGTERM" : "SIGINT");
    if (!timeout && sent) command.interrupted = true;
    // If the shell outlived it, its next command isn't killed.
    command.killTimer ??= setTimeout(() => {
      if (command.running && command.shell.active === command) signalGroup(pid, "SIGKILL");
    }, killGraceMs);
    return sent;
  }

  /** Until the command is done, `ms` passed, or who waits is gone (`signal`). */
  async function until(command: Command, ms: number, signal?: AbortSignal) {
    if (!command.running || ms <= 0 || signal?.aborted) return;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        command.waiters.delete(done);
        signal?.removeEventListener("abort", done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      command.waiters.add(done);
      signal?.addEventListener("abort", done, { once: true });
      if (!command.running) done();
    });
  }

  /** Ends a shell: no more commands, its command stopped, SIGKILL after the grace. */
  async function end(shell: Shell) {
    shell.child.stdin?.end();
    signalGroup(shell.child.pid, "SIGTERM");
    const timer = setTimeout(() => signalGroup(shell.child.pid, "SIGKILL"), killGraceMs);
    await shell.drained;
    clearTimeout(timer);
  }

  // Shells unused for a while go.
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [key, shell] of shells) {
      if (!shell.active && !shell.dead && now - shell.lastUsed >= shellIdleMs) {
        shells.delete(key);
        void end(shell);
      }
    }
  }, Math.max(10, Math.min(60_000, shellIdleMs / 2)));
  sweeper.unref();

  /** Whose shell: its folder and who, and its session (an agent's thread), when it has one. */
  const keyOf = (input: { scope: TerminalInput["scope"]; session?: unknown }) => {
    const key = spaces.key(input.scope);
    if (input.session === undefined) return key;
    if (typeof input.session !== "string" || !input.session || input.session.length > 512) {
      fail("session must be a string of 1 to 512 characters");
    }
    return `${key}\u0000${input.session}`;
  };

  const empty = (commandId: string, folder: string, shell?: Shell): TerminalResult => ({
    state: "idle",
    commandId,
    stdout: "",
    stderr: "",
    stdoutTruncated: false,
    stderrTruncated: false,
    exitCode: null,
    timedOut: false,
    interrupted: false,
    durationMs: 0,
    cwd: where(folder, shell && !shell.dead ? shell.cwd : folder),
  });

  return {
    async submit(input: TerminalInput): Promise<TerminalResult> {
      const started = Date.now();
      if (closed) fail("The computer is stopping", "stopping");
      const key = keyOf(input);
      const folder = await spaces.folder(input.scope);
      if (input.operation !== undefined && input.operation !== "interrupt") {
        fail(`Unknown operation "${input.operation}"`);
      }
      if (input.operation === "interrupt" && !input.commandId) fail("interrupt needs a commandId");
      if (!input.operation && typeof input.stdin !== "string") fail("stdin is required");
      const env = givenEnv(input.env);
      prune();
      const current = shells.get(key);
      let command: Command | undefined;
      if (input.commandId) {
        command = commands.get(input.commandId);
        if (!command || command.owner !== key) {
          if (input.operation === "interrupt") return empty(input.commandId, folder, current);
          fail("Unknown or expired commandId", "not_found");
        }
        if (input.operation === "interrupt" && !command.running) {
          return empty(input.commandId, folder, command.shell);
        }
      } else if (current && !current.dead) {
        command = current.active;
        // A new command while one runs: refused, never typed into the one running.
        if (command?.running && input.stdin) {
          fail(
            `This shell is still running command ${command.id} (for ${
              Math.round((Date.now() - command.started) / 1000)
            } s): give its commandId to see it, type into it or interrupt it, and send the new ` +
              "command once it ends (run long ones with start_job).",
            "busy",
          );
        }
      }
      if (!command) {
        if (!input.stdin) return empty(randomUUID(), folder, current);
        if (starting.has(key)) fail("This shell is starting a command", "busy");
        starting.add(key);
        let shell: Shell;
        try {
          shell = await shellOf(key, folder, env);
        } finally {
          starting.delete(key);
        }
        if (shell.active) fail("This shell is busy", "busy");
        if (closed) {
          void end(shell);
          fail("The computer is stopping", "stopping");
        }
        const id = randomUUID();
        command = {
          id,
          owner: key,
          shell,
          stdout: "",
          stderr: "",
          written: { stdout: 0, stderr: 0 },
          answered: { stdout: 0, stderr: 0 },
          exitCode: null,
          running: true,
          timedOut: false,
          answering: 0,
          started,
          lastActivity: started,
          markers: 0,
          script: join(shell.directory, `${id}${scriptExtension(program)}`),
          waiters: new Set(),
        };
        shell.active = command;
        shell.lastUsed = started;
        commands.set(id, command);
        try {
          await writeFile(command.script, input.stdin, { mode: 0o600 });
          shell.child.stdin!.write(`${id}\n`);
        } catch (error) {
          signalGroup(shell.child.pid, "SIGKILL");
          throw error;
        }
        const timed = command;
        timed.timer = setInterval(() => {
          const now = Date.now();
          if (now - timed.lastActivity >= idleMs || now - timed.started >= runtimeMs) {
            stop(timed, true);
          }
        }, Math.max(5, Math.min(1000, idleMs / 4, runtimeMs / 4)));
        timed.timer.unref();
      } else if (input.operation === "interrupt") {
        if (stop(command, false)) command.seen = true;
        else command.interrupted = false;
      } else if (input.stdin) {
        if (!command.running) fail("That command has finished; stdin wasn't sent", "not_found");
        command.lastActivity = Date.now();
        command.shell.lastUsed = Date.now();
        command.shell.child.stdin!.write(input.stdin);
      }
      command.answering++;
      await until(command, yieldMs);
      command.answering--;
      // Answered done: its who sees how it ended.
      if (!command.running) command.seen = true;
      const stdout = unread(command, "stdout");
      const stderr = unread(command, "stderr");
      return {
        state: command.running ? "running" : "idle",
        commandId: command.id,
        stdout: stdout.text,
        stderr: stderr.text,
        stdoutTruncated: stdout.truncated,
        stderrTruncated: stderr.truncated,
        exitCode: command.running ? null : command.exitCode,
        timedOut: command.timedOut,
        ...(command.interrupted === undefined ? {} : { interrupted: command.interrupted }),
        durationMs: Date.now() - started,
        cwd: where(folder, command.shell.cwd),
      };
    },
    /**
     * Answers once a command of whose's ends (how, the end of what it wrote, and whether whose
     * saw that already), or after `ms` with it still running: who waits on it asks again. One
     * that ended answers at once while it's kept. It answers nothing of the terminal's: its next
     * answer is as it would have been.
     */
    async wait(input: TerminalWaitInput, signal?: AbortSignal): Promise<TerminalWaited> {
      if (closed) fail("The computer is stopping", "stopping");
      const key = keyOf(input);
      if (typeof input.commandId !== "string" || !input.commandId) fail("commandId is required");
      prune();
      const command = commands.get(input.commandId);
      if (!command || command.owner !== key) {
        fail(`Unknown or expired commandId "${input.commandId}"`, "not_found");
      }
      const ms = typeof input.ms === "number" && input.ms >= 0
        ? Math.min(input.ms, WAIT_MS)
        : WAIT_MS;
      await until(command, ms, signal);
      const which = { commandId: command.id, startedAt: new Date(command.started).toISOString() };
      if (command.running) return { ...which, state: "running" };
      const tail = typeof input.tail === "number" && input.tail >= 0 ? input.tail : 2_000;
      const cut = (stream: Stream) => tail === 0 ? "" : command[stream].slice(-tail);
      const stdout = cut("stdout");
      const stderr = cut("stderr");
      return {
        ...which,
        state: "ended",
        how: how(command),
        exitCode: command.exitCode ?? 0,
        endedAt: new Date(command.ended!).toISOString(),
        seen: !!command.seen,
        stdout,
        stderr,
        stdoutTruncated: stdout.length < command.written.stdout,
        stderrTruncated: stderr.length < command.written.stderr,
      };
    },
    /** Every shell ends (the computer is stopping). */
    async stopAll() {
      closed = true;
      clearInterval(sweeper);
      await Promise.allSettled(opening.values());
      const all = new Set([...shells.values(), ...[...commands.values()].map((c) => c.shell)]);
      await Promise.all([...all].map((shell) => end(shell)));
      shells.clear();
      commands.clear();
    },
  };
}
