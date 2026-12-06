---
title: "Chapter 15: A computer for your agents"
description: "People connect a machine to a space, and its agents run commands, jobs, files and a browser there, asking first. Pairz's computers, composed: North's command waits for Ana's yes, North can't give it for her, and her yes resumes the same turn."
section: Build Compass
order: 150
status: stable
---

# Chapter 15: A computer for your agents

> Part 4 · Code: `chapter-15` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [installing a computer](../../guides/installing-a-computer.md),
> [computers](../../reference/plugins/computers.md),
> [computers on the web](../../reference/plugins/computers-web.md)

## The pain

An agent that can only talk argues about whether something works. Give it a real machine and it can
find out: run the tests, try the page, build the prototype. But a machine is where damage happens.
An agent that runs any command it likes, as whoever set it up, is one bad prompt away from deleting
the wrong folder or sending the wrong file.

## The problem

You want people to connect a machine of theirs to a space, for its agents, with a code only they can
make. The agents should work there in a folder of the space's own. Before an agent runs a command,
starts a job or writes a file, it should ask, and wait. Only the person should be able to say yes:
not the agent, even one working for them. And the yes should resume the same turn, with the
command's output.

## The request

```text
Read node_modules/pairz/AGENTS.md, the guide installing-a-computer.md, and the computers and
computers-web plugin pages ("A computer in tests" too). Let people connect a machine to a space
for its agents: Pairz's `computers` (before `webTools`, so webTools' `web_search` is the one
agents get), `computersWeb` in the browser, and `computerDownloads` in the server (this Pairz's
release of the computer program). Give the team production's computer tools (without `preview`
and `publish`, which need domains of the app's), and restore the lines in their instructions and
charter that name them. Test with `fakeComputer`: North's command waits for Ana's yes, North
can't give it for her, and once she says yes the same turn goes on with the command's output.
```

<!-- rc.88: "A computer in tests" and `fakeComputer` (from `pairz/testing`) ship with rc.88; on rc.87 the reference has neither, and the chapter's test skips. -->

## The solution

The files that change: `git diff chapter-14 chapter-15`.

<!-- cleanup: this commit also edits two older tests, because the computer's context joins the turn part: chapter 7's turn-part assertion reads the last context, and chapter 11's history test sets `context: { computer: null }`. The cleanup pass folds both into chapters 7 and 11; then this note goes. -->

### computers, before webTools

`app.ts` adds `computers` right before `webTools`, with production's comment:

```ts
computers,
// After computers: its `web_search` is the one agents use, with or without a computer.
webTools,
```

The computers plugin has a `web_search` of its own, which searches from the connected machine. A
later plugin's resource replaces an earlier one's, so webTools', which works with or without a
computer, is the one agents get. The order is the meaning.

There are no settings. `computers.approve` asks before commands, jobs and writes unless set, which
is what this chapter wants. The rest (a public address for computers, sealed secrets, previews) is
for an app with domains of its own.

### Where the program comes from

`server.ts` adds `computerDownloads`, so a space's Computer tab gives a one-line install of the
computer program from this Pairz's release:

```ts
// Where computers get the program: this Pairz's release, whose manifest is read once, online.
// Without it, the Computer tab gives the command that runs the program from Pairz's code instead.
const downloads = await computerDownloads().catch((error: Error) => {
  console.error(`Computer downloads unavailable: ${error.message}`);
});
```

It's the host's concern, not the app's: it runs on Node only, and reads the release's list online,
once, at start. So it's in `server.ts`, not in `app.ts`'s list, and the terminal and the tests don't
load it. If it fails, the server says so and goes on.

`front.ts` adds `computersWeb`: a space's Computer tab, the connect dialog, and the card in a chat
where a person answers what an agent asks.

### What the agents may do there

`plugins/compass/resources/agents.ts` adds production's computer tools, minus two:

```ts
/**
 * What agents do on the space's computer, when one is connected (the computers plugin's tools).
 * Production's list also has `preview` and `publish`, which give what a job serves an address of
 * its own: they need domains of the app's (`computers.previews`), which an app on this machine
 * hasn't.
 */
const COMPUTER = [
  "terminal",
  "start_job",
  "list_jobs",
  "job_logs",
  "stop_job",
  "list_files",
  "read_file",
  "write_file",
  "edit_file",
  // Files between the chat and the computer: one sent in the chat saved there, one from there sent.
  "save_file",
  "send_file",
  "browser",
];
```

`...COMPUTER` follows `...WEB` in the team's tools. East's and South's instructions get production's
computer lines back: East builds on the space's computer when one is connected, and South runs or
tries what it checks there. The charter's web paragraph now says "always, with or without a
computer", and production's computer paragraph follows it:

```text
**The computer**, when one is connected to the space: files, tests, prototypes, calculations, a
browser for pages that need one. Use it to make things real instead of arguing, and report what
actually ran, not what you meant to run.
```

Every line says "when one is connected": what an agent is told stays true in a space with no
computer.

### The test

`tests/kit.ts` lets a test's runtime also listen on an in-process topic, `start(moves, { topic })`,
where a test's computer connects. The chapter's test:

<!-- rc.88: once the course is on rc.88, replace the `import * as testing` lookup, the cast and the `FakeComputer` type with `import { fakeComputer } from "pairz/testing"`, drop the `skip` option and the `!`, and show that version here. -->

```ts
/**
 * Pairz's computer for tests: it connects as the computer program does, with a person's code, and
 * answers a command with `ran <command>`, running nothing. Goes with rc.88, whose `pairz/testing`
 * exports it: then this is `import { fakeComputer } from "pairz/testing"`, and the test runs.
 */
const { fakeComputer } = testing as typeof testing & { fakeComputer?: FakeComputer };
```

```ts
test(
  "North's command on Ana's computer waits for her yes, and only she can give it",
  { skip: !fakeComputer && "needs fakeComputer from pairz/testing (pairz 1.0.0-rc.88)" },
```

Pairz 1.0.0-rc.87 doesn't export a fake computer for tests. The next release does, so the test is
written for it, and skips with its reason until then. `npm run check` passes either way. The heart
of it:

```ts
// North asked, and its turn waits: nothing ran, and North wasn't called again.
const [asked] = await runtime.query<Approval[]>("approval.pending", {}, { actor: ana });
assert.equal(asked.agent, "north");
assert.equal(asked.detail, "npm test");
assert.deepEqual(ran(), []);
assert.equal(north.sent.length, 1);

// Only Ana says yes: not North, though it works for her.
const northForAna: Actor = { kind: "agent", id: "north", for: ana, in: ana.in };
await assert.rejects(
  runtime.call(
    "chat.approve",
    { approval: asked._id, answer: "always" },
    { actor: northForAna },
  ),
  { code: "forbidden" },
);
assert.deepEqual(ran(), []);

// Her yes, this once: the same turn goes on, the command runs, and North reads its output.
await runtime.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: ana });
await runtime.idle();
assert.deepEqual(ran(), ["npm test"]);
assert.equal(north.sent.length, 2);
assert.match(north.sent[1].messages.at(-1)?.text ?? "", /ran npm test/);
assert.deepEqual(await runtime.query("approval.pending", {}, { actor: ana }), []);
```

Before that, Ana makes a one-time code (`computer.code`) and the fake computer connects with it, as
the real program does. After it, the test checks that her answer is in the conversation, as hers:
"Yes, this once: npm test".

### What Pairz guarantees

- **A machine joins a space only by its person's one-time code.** `computer.code` is in person only,
  works once, for 10 minutes. The program's first connection with it makes a computer of theirs at a
  desk in that space, with a folder of its own.
- **An agent asks before it runs a command, starts a job or writes a file.** The tool records an
  approval and the turn waits; it doesn't fail or poll. The question is a message in the
  conversation, answered on its card: once, for this conversation, always, or no.
- **Only the person says yes.** `chat.approve` is in person only, so North working for Ana is
  refused, and so are a key and a routine.
- **The yes resumes the same turn.** No new turn, no second ask: the call runs then, and the model
  reads its output. North is called exactly twice.
- **The yes is on the record as hers,** and her answer is a message in the conversation.
- **Reading and listing need no yes.** Each agent and person has its own shell, jobs and browser on
  the machine, in the space's folder.
- **Agents are told where they work,** in a `computer` context in the turn part: whose machine,
  which shell, what waits for a yes.

## Review it

1. **Plugin order is meaning** (AGENTS.md, "How Pairz works": a later plugin's resources patch an
   earlier one's). `computers` before `webTools`, with the comment that says why.
2. **What an agent is told is true.** The listed tools are the ones that work here: `preview` and
   `publish` are left out, with the reason in a comment, and the instructions and charter say "when
   one is connected".
3. **Host concerns stay in the host** (AGENTS.md: "Settings are resources, not code").
   `computerDownloads` is Node-only and online, so it's `server.ts`'s, and its failure is said, not
   fatal.
4. **Don't catch `needs_approval`** (AGENTS.md: "don't catch it, let it through to the turn"). No
   app code wraps the computer's tools; the waiting is Pairz's.
5. **Tests need no key and no machine** (AGENTS.md, "Test without an API key"): a scripted model and
   a fake computer, on an in-process topic.
6. **Names match the reference and the `.d.ts`, not memory:** `computer.code`, `desk.here`,
   `approval.pending`, `chat.approve { approval, answer }`, and the answers
   `once | thread | always | deny`.

## Check it works

```sh
npm run check
```

On rc.87, today's release, the chapter's test skips with its reason:

<!-- rc.88: replace this output with the test passing, once the course is on rc.88. -->

```text
﹣ North's command on Ana's computer waits for her yes, and only she can give it (0.27575ms) # needs fakeComputer from pairz/testing (pairz 1.0.0-rc.88)
```

On the tag, that's 28 tests passing and this one skipped. Run against the next release, built from
Pairz's source, it passes:

```text
✔ North's command on Ana's computer waits for her yes, and only she can give it (213.4915ms)
```

What North sees in that run, from a probe on the next release (not committed). The turn part of its
first call:

```text
<context name="computer">
You work on this space's computer, testbox (Ana's own, testos), not on a machine of yours: your terminal, jobs and files are in its folder for this space (/tmp/root/personal; its shell is bash), and your browser and web searches run there too (the browser hidden, unless you show its window on their screen for them to watch or step in: to sign in, say).
Before you run commands, start jobs, write or edit files, Ana says yes: the tool asks them, and you wait. They see your request where they talk with you and answer there (on the web, a card in the conversation; in the terminal, a line above where they type, answered with /approve). Once they answer, it runs, and you go on with what it returned (or their no). Reading files, listing and searching need no yes.
</context>
```

and the conversation, after:

```text
ana → north: Run the tests.
north:  [terminal → Waiting for Ana's yes to run this on their computer: npm test
It's a question on a card in this conversation: you go on once it's answered.]
north → ana: May I run this on your computer?
npm test
ana → north: Yes, this once: npm test
north:  [terminal → {"state":"idle","commandId":"c1","stdout":"ran npm test","stderr":"","exitCode":0,…}]
north → ana: The tests pass.
```

The context is Pairz's general text, and two of its phrases don't fit Compass exactly: web searches
run on the server here, since webTools' `web_search` is the one agents use, and Compass's terminal
has no `/computer connect`. The web half, the space's Computer tab, is right.

On the web, with no key and no machine connected (`COMPASS_OWNERS=ana npm run dev`), Ana's Personal
space has a Computer tab: "No computer here yet. Connect one, and agents in your chats run commands
and jobs, read and write files, browse and search on it, in a folder of its own. They ask before
they change anything." Its "Connect a computer" dialog gives one line to run on the machine:

```text
Connect your own machine to Personal
1 Install the computer program   [macOS | Linux | Windows]
In Terminal on that Mac, run:
$ curl -fsSL https://github.com/pairzhq/pairz/releases/download/v1.0.0-rc.87/install.sh |
    sh -s -- http://127.0.0.1:8951 --code C58E-RQHS --from https://github.com/pairzhq/pairz/releases/download/v1.0.0-rc.87/
The code works once, for 9:57 more
Download it instead   v1.0.0-rc.87
2 It connects, then keeps running in the background, and starts when you log in. Each space gets a folder in ~/Computer on it.
Waiting for your computer…
```

That line was shown, not run, for this chapter. On a machine you mean to give your agents, run it:
the dialog turns to "Connected". Then ask North, with a key, to run the tests, and answer its card.

## What this unlocks

- **Agents that make things real.** On a connected machine, East builds and South tests, instead of
  arguing.
- **A yes that's yours alone.** Nothing changes on your machine until you say so, and no agent can
  say it for you.
- **Your plans, on your machine.** A connected computer can also run AI plans signed in there, which
  chapter 16 puts to work.

## Your challenge

With the next release installed, ask your agent for a second test: Ana answers "thread" instead of
"once", and North runs a second command in the same conversation. Is it asked again? Then a third
command in a new conversation: is it asked then? Review whether the test checks the record of both
answers, or only the commands that ran.

Next, tiers, and people's plans.
