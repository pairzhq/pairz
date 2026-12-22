/**
 * The computer's terminal, as the feature uses it: a shell per space's folder
 * and who, answering within about a second, polled until done, interrupted;
 * and a wait for a command's end (`computer.terminal.wait`).
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { test } from "../../../testing/mod.ts";
import {
  type Failed,
  type Info,
  type Scope,
  type TerminalResult,
  type TerminalWaited,
  WORK,
} from "../lib/workloads.ts";
import { setup } from "./program-setup.ts";

const scope = (who: string, folder = "alpha"): Scope => ({ space: `space-${folder}`, folder, who });

/** bash's contract: a Windows computer's shell is PowerShell, whose is program-powershell.test.ts. */
const posix = (name: string, fn: () => Promise<void>) =>
  test({ name, ignore: process.platform === "win32", fn });

posix("two agents in one space keep their own working directory and environment", async () => {
  await setup(async ({ work }) => {
    const run = (who: string, stdin: string) =>
      work<TerminalResult>(WORK.terminal, { scope: scope(who), stdin });
    const a = await run("agent:a", "mkdir -p sub && cd sub && export SECRET_X=1 && echo set");
    assertEquals([a.state, a.stdout, a.exitCode, a.cwd], ["idle", "set\n", 0, "sub"]);
    const b = await run("agent:b", 'echo "x=$SECRET_X"');
    assertEquals([b.stdout, b.cwd], ["x=\n", "."]);
    const again = await run("agent:a", 'echo "x=$SECRET_X"; pwd');
    assertEquals(again.cwd, "sub");
    assertMatch(again.stdout, /^x=1\n.*\/alpha\/sub\n$/);
    // What a command writes to stderr, and how it ends, come apart.
    const failed = await run("agent:b", "echo out; echo err >&2; exit 3");
    assertEquals([failed.stdout, failed.stderr, failed.exitCode], ["out\n", "err\n", 3]);
    // Its shell ended; the next command gets a new one, at the space's folder.
    assertEquals((await run("agent:b", "pwd")).cwd, ".");
  });
});

posix("two spaces have folders of their own", async () => {
  await setup(async ({ work, root }) => {
    const pwd = (folder: string) =>
      work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a", folder),
        stdin: "pwd; touch here",
      });
    const alpha = await pwd("alpha");
    const beta = await pwd("beta");
    assertEquals(alpha.stdout.trim(), realpathSync(join(root, "alpha")));
    assertEquals(beta.stdout.trim(), realpathSync(join(root, "beta")));
    const ls = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:b", "beta"),
      stdin: "ls",
    });
    assertEquals(ls.stdout, "here\n");
  });
});

posix("a long command answers while running, then polls to completion", async () => {
  await setup(async ({ work }) => {
    const started = Date.now();
    const first = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "echo starting; sleep 2; echo finished",
    });
    assertEquals([first.state, first.exitCode, first.stdout], ["running", null, "starting\n"]);
    assert(Date.now() - started < 1900, "it answered within about a second");
    let last = first;
    const out = [first.stdout];
    while (last.state === "running") {
      last = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "",
        commandId: first.commandId,
      });
      assertEquals(last.commandId, first.commandId);
      out.push(last.stdout);
    }
    assertEquals([last.exitCode, out.join("")], [0, "starting\nfinished\n"]);
    // Another agent can't poll it.
    const theirs = await work<{ error: { code: string } }>(WORK.terminal, {
      scope: scope("agent:b"),
      stdin: "",
      commandId: first.commandId,
    });
    assertEquals(theirs.error.code, "not_found");
  });
});

posix("a running command reads stdin sent to it, and is interrupted", async () => {
  await setup(async ({ work }) => {
    const asking = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: 'read -r name; echo "hello $name"',
    });
    assertEquals(asking.state, "running");
    const answered = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "Ada\n",
      commandId: asking.commandId,
    });
    assertEquals([answered.state, answered.stdout, answered.exitCode], ["idle", "hello Ada\n", 0]);

    const sleeping = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "export KEPT=yes; sleep 30",
    });
    assertEquals(sleeping.state, "running");
    const stopped = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      operation: "interrupt",
      commandId: sleeping.commandId,
    });
    assertEquals([stopped.state, stopped.interrupted, stopped.exitCode], ["idle", true, 130]);
    // The shell outlived it, with what the command set.
    const after = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: 'echo "kept=$KEPT"',
    });
    assertEquals(after.stdout, "kept=yes\n");
  });
});

posix(
  "two runs of one agent, in two threads, each have a shell; a busy one refuses a new command",
  async () => {
    await setup(async ({ work }) => {
      // Runs of agent a in a thread and in a subthread of it, at once.
      const run = (session: string, stdin: string, more: Record<string, unknown> = {}) =>
        work<TerminalResult & Failed>(WORK.terminal, {
          scope: scope("agent:a"),
          session,
          stdin,
          ...more,
        });
      const main = await run("t1", 'read -r name; echo "main got $name"');
      assertEquals(main.state, "running");
      // The subthread's run starts its own command at once: not typed into main's `read`.
      const side = await run("t1:sub", "mkdir -p side && cd side && echo side ran");
      assertEquals([side.state, side.stdout, side.cwd], ["idle", "side ran\n", "side"]);
      // Nor can it see, answer or stop main's command.
      const peek = await run("t1:sub", "intruder\n", { commandId: main.commandId });
      assertEquals(peek.error?.code, "not_found");
      // In main's own thread, a new command while its command runs is refused, never its input.
      const busy = await run("t1", "echo second");
      assertEquals(busy.error?.code, "busy");
      assertMatch(busy.error!.message, new RegExp(main.commandId));
      const answered = await run("t1", "Ada\n", { commandId: main.commandId });
      assertEquals([answered.state, answered.stdout], ["idle", "main got Ada\n"]);
      // Each kept its own working directory.
      assertEquals((await run("t1", "pwd")).cwd, ".");
      assertEquals((await run("t1:sub", "pwd")).cwd, "side");
      // A wait finds a command by its session only.
      const sleeping = await run("t1", "sleep 0.3; echo up");
      const wrong = await work<Failed>(WORK.terminalWait, {
        scope: scope("agent:a"),
        session: "t1:sub",
        commandId: sleeping.commandId,
        ms: 100,
      });
      assertEquals(wrong.error.code, "not_found");
      const waited = await work<TerminalWaited>(WORK.terminalWait, {
        scope: scope("agent:a"),
        session: "t1",
        commandId: sleeping.commandId,
      });
      assertEquals(waited.state === "ended" ? waited.stdout : waited.state, "up\n");
    });
  },
);

posix("a command times out, and a shell unused for a while goes", async () => {
  await setup(async ({ work }) => {
    const slow = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "sleep 5",
    });
    let last = slow;
    while (last.state === "running") {
      last = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "",
        commandId: slow.commandId,
      });
    }
    assertEquals([last.timedOut, last.exitCode], [true, 143]);

    await work(WORK.terminal, { scope: scope("agent:b"), stdin: "export GONE=no" });
    await new Promise((resolve) => setTimeout(resolve, 700));
    const fresh = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:b"),
      stdin: 'echo "gone=$GONE"',
    });
    assertEquals(fresh.stdout, "gone=\n");
  }, { shells: { runtimeMs: 400, shellIdleMs: 300 } });
});

posix("children see the person's environment, not the program's own settings", async () => {
  const env = process.env;
  env.PAIRZ_TEST_HIDDEN = "hidden";
  env.PERSON_TEST_SHOWN = "shown";
  try {
    await setup(async ({ work }) => {
      const seen = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: 'echo "${PAIRZ_TEST_HIDDEN:-none} $PERSON_TEST_SHOWN"',
      });
      assertEquals(seen.stdout, "none shown\n");
    });
  } finally {
    delete env.PAIRZ_TEST_HIDDEN;
    delete env.PERSON_TEST_SHOWN;
  }
});

posix(
  "a wait answers once a command ends, at once when it had, and leaves the terminal's answers",
  async () => {
    await setup(async ({ work }) => {
      // The app knows to ask for it: the program says it serves it.
      const info = await work<Info>(WORK.info, {});
      assert(info.serves?.includes(WORK.terminalWait), "it serves the wait");
      const slow = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "echo one; sleep 1.5; echo two; echo oops >&2; exit 3",
      });
      assertEquals([slow.state, slow.stdout], ["running", "one\n"]);
      const ended = await work<TerminalWaited>(WORK.terminalWait, {
        scope: scope("agent:a"),
        commandId: slow.commandId,
      });
      assert(ended.state === "ended");
      // Whole, by default: everything it wrote, not only what the terminal hadn't answered yet.
      assertEquals([ended.stdout, ended.stdoutTruncated], ["one\ntwo\n", false]);
      // Nobody's terminal answer said it ended: whoever waits tells them.
      assertEquals(ended.seen, false);
      // Ended and kept: asked again, it answers at once, with how and the end of each stream.
      const started = Date.now();
      const again = await work<TerminalWaited>(WORK.terminalWait, {
        scope: scope("agent:a"),
        commandId: slow.commandId,
        ms: 60_000,
        tail: 4,
      });
      assert(Date.now() - started < 1000, "it answered at once");
      assert(again.state === "ended");
      assertEquals(
        [again.how, again.exitCode, again.stdout, again.stderr],
        ["exited", 3, "two\n", "ops\n"],
      );
      assertEquals([again.stdoutTruncated, again.stderrTruncated], [true, true]);
      assert(again.endedAt >= again.startedAt);
      // The terminal's next answer is what it would have been: what it wrote since the last.
      const polled = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "",
        commandId: slow.commandId,
      });
      assertEquals([polled.state, polled.stdout, polled.stderr], ["idle", "two\n", "oops\n"]);
      // Answered done since: its who saw how it ended, and a wait says so.
      const after = await work<TerminalWaited>(WORK.terminalWait, {
        scope: scope("agent:a"),
        commandId: slow.commandId,
      });
      assert(after.state === "ended");
      assertEquals(after.seen, true);
    });
  },
);

posix(
  "a terminal answer waiting as a command ends: a wait woken first still says it was seen",
  async () => {
    await setup(async ({ work }) => {
      const slow = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "sleep 1.5; echo done",
      });
      assertEquals(slow.state, "running");
      // The wait first, as whoever watches it waits from the start; then its who looks, and the
      // command ends while both wait.
      const waiting = work<TerminalWaited>(WORK.terminalWait, {
        scope: scope("agent:a"),
        commandId: slow.commandId,
      });
      const looked = await work<TerminalResult>(WORK.terminal, {
        scope: scope("agent:a"),
        stdin: "",
        commandId: slow.commandId,
      });
      assertEquals([looked.state, looked.stdout], ["idle", "done\n"]);
      const ended = await waiting;
      assert(ended.state === "ended");
      assertEquals(ended.seen, true);
    });
  },
);

posix("a wait on a running command answers when it ends, or `running` at its cap", async () => {
  await setup(async ({ work }) => {
    const build = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "sleep 1.5; echo built",
    });
    assertEquals(build.state, "running");
    // Its cap passed first: still running, and nothing of its output.
    const still = await work<TerminalWaited>(WORK.terminalWait, {
      scope: scope("agent:a"),
      commandId: build.commandId,
      ms: 50,
    });
    assertEquals(still, {
      state: "running",
      commandId: build.commandId,
      startedAt: still.startedAt,
    });
    // It ends while waited on: the answer comes then, well before the cap.
    const started = Date.now();
    const ended = await work<TerminalWaited>(WORK.terminalWait, {
      scope: scope("agent:a"),
      commandId: build.commandId,
    });
    assert(Date.now() - started < 10_000, "it answered when the command ended");
    assert(ended.state === "ended");
    assertEquals([ended.how, ended.exitCode, ended.stdout, ended.stderr], [
      "exited",
      0,
      "built\n",
      "",
    ]);
  });
});

posix("a wait on an unknown command, or another's, is refused", async () => {
  await setup(async ({ work }) => {
    const unknown = await work<Failed>(WORK.terminalWait, {
      scope: scope("agent:a"),
      commandId: "no-such-command",
    });
    assertEquals(unknown.error, {
      code: "not_found",
      message: 'Unknown or expired commandId "no-such-command"',
    });
    const mine = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "echo mine",
    });
    const theirs = await work<Failed>(WORK.terminalWait, {
      scope: scope("agent:b"),
      commandId: mine.commandId,
    });
    assertEquals(theirs.error.code, "not_found");
    const none = await work<Failed>(WORK.terminalWait, { scope: scope("agent:a") });
    assertEquals(none.error, { code: "invalid", message: "commandId is required" });
  });
});

posix("a wait says how a command ended: interrupted, timed out, killed", async () => {
  await setup(async ({ work }) => {
    const run = (stdin: string) =>
      work<TerminalResult>(WORK.terminal, { scope: scope("agent:a"), stdin });
    const wait = (commandId: string) =>
      work<TerminalWaited>(WORK.terminalWait, { scope: scope("agent:a"), commandId });

    const sleeping = await run("sleep 30");
    const waiting = wait(sleeping.commandId);
    await work(WORK.terminal, {
      scope: scope("agent:a"),
      operation: "interrupt",
      commandId: sleeping.commandId,
    });
    const interrupted = await waiting;
    assert(interrupted.state === "ended");
    // Its who interrupted it: they know how it ended.
    assertEquals([interrupted.how, interrupted.exitCode, interrupted.seen], [
      "interrupted",
      130,
      true,
    ]);

    // Past the terminal's limit on running (`runtimeMs`).
    const slow = await run("sleep 5");
    const timedOut = await wait(slow.commandId);
    assert(timedOut.state === "ended");
    assertEquals([timedOut.how, timedOut.exitCode, timedOut.seen], ["timed_out", 143, false]);

    // A program it ran ended by a signal (its own, here): killed, with 128 and the signal's number.
    const killed = await wait((await run("bash -c 'kill -9 $$'")).commandId);
    assert(killed.state === "ended");
    assertEquals([killed.how, killed.exitCode], ["killed", 137]);
  }, { shells: { yieldMs: 100, runtimeMs: 1000 } });
});

posix("output past what's kept: an answer has its end and says so, as a wait does", async () => {
  await setup(async ({ work }) => {
    const long = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "printf 0123456789; sleep 1.5; printf abc",
    });
    assertEquals([long.state, long.stdout, long.stdoutTruncated], ["running", "23456789", true]);
    const ended = await work<TerminalWaited>(WORK.terminalWait, {
      scope: scope("agent:a"),
      commandId: long.commandId,
    });
    assert(ended.state === "ended");
    assertEquals([ended.stdout, ended.stdoutTruncated], ["56789abc", true]);
    // The terminal's next answer: only what's new since its last, whole.
    const polled = await work<TerminalResult>(WORK.terminal, {
      scope: scope("agent:a"),
      stdin: "",
      commandId: long.commandId,
    });
    assertEquals([polled.stdout, polled.stdoutTruncated], ["abc", false]);
  }, { shells: { outputChars: 8 } });
});
