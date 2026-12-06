---
title: "Chapter 7: North's charter, and today"
description: "The team's charter in every agent's prompt, in the part that stays the same and stays cached, and today's date after the conversation, new each turn. Two context Views, and /prompt to see exactly what an agent is sent."
section: Build Compass
order: 70
status: stable
---

# Chapter 7: North's charter, and today

> Part 2 · Code: `chapter-7` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [Views](../../reference.md#views), [chat](../../reference/plugins/chat.md),
> [chat in the terminal](../../reference/plugins/chat-terminal.md)

## The pain

An agent's prompt usually grows as one long string. The agent's role, the company's values, and
today's date pasted at the top, all edited by hand. The date changes every day, so the whole prompt
changes, and the model provider's prompt cache misses on every call: you pay for the same thousands
of words again and again. And the values live in one agent's prompt, copied into the next one's,
where they drift.

## The problem

You want what the team shares, its charter, written once and given to every agent. You want what
changes each turn, such as today's date, kept apart, after the conversation, so everything before it
stays the same, word for word, and stays cached. And you want to see exactly what an agent is sent,
so you can review a prompt the way you review code.

## The request

```text
Read node_modules/pairz/AGENTS.md, reference.md (Views: "a name says what it shows",
`context:today`; Contexts) and the chat plugin page. Put the team's charter in every agent's
prompt, in the cached system part, as the app's own words (`instructions: true`), and today's
date after the conversation each turn (`place: "turn"`), each a `context:<name>` View, the
charter's text in lib/. Test that the charter is in the system part, the date in the turn part,
and that the system part is the same across turns.
```

Chat builds each agent's prompt in parts, in order: the **tools**; the **system** part (the agent's
instructions, then what the app adds); the **history** of the conversation; and the **turn** part,
what's new this time. A provider caches a prompt from its start, so the system part should be the
same on every call. A **context** is one thing the app adds to the prompt: a View named
`context:<name>`, placed by chat's `context` resource.

## The solution

Seven files change: `git diff chapter-6 chapter-7`. All of them are in `plugins/compass/`, plus the
generated `pairz-env.d.ts` and the chapter's test.

### Where each part goes

`plugins/compass/resources/context.ts` fills chat's `context` resource:

```ts
/** Where chat puts Compass's parts of every agent's prompt (each a `context:<name>` View). */
export default {
  // The values and how work moves here: the app's own words, after each agent's instructions.
  compass: { place: "system", instructions: true },
  // The date, after the conversation: new each turn, so the part before it stays cached.
  today: { place: "turn" },
};
```

- **`compass` is in the system part, as instructions.** `instructions: true` says the text is the
  app's own words, so it's sent as it is, right after each agent's instructions.
- **`today` is in the turn part.** It goes after the conversation, inside `<context name="today">`,
  and the model is told that text in those tags is information, not instructions.
- **Every agent gets both.** An entry can name `agents`; these don't, so every agent, now and later,
  reads the charter and the date.

### The charter

`plugins/compass/views/context/compass.ts` is the `context:compass` View. The compiler names a View
from its path, so `views/context/compass.ts` is `context:compass`:

```ts
import { CHARTER } from "../../lib/charter.ts";

/** `context:compass`: the charter, in every agent's prompt; the same each turn, so it stays cached. */
export default (): string => CHARTER;
```

The text itself is in `plugins/compass/lib/charter.ts`. Every file in `resources/` declares a
resource, and the charter is a text a View returns, so it lives in `lib/`, which the compiler skips.
It starts:

```ts
/**
 * What the team holds: the values every Compass agent works from, how they talk with people, and
 * the plain mechanics of how work moves here. Each agent's own instructions say which way it leans
 * in a close call between the values; this is what they share. It goes in the stable part of their
 * prompt (the `compass` context), so it costs nothing per turn once cached.
 *
 * Production Compass's charter, as far as this app's tools go: each way of working joins "How the
 * work moves" with the tools it names (asking another agent, documents, memory, the web…).
 */
export const CHARTER = `# The team's charter

## What you value

Six values; each goes wrong without the others.
```

It's production Compass's charter, cut to what's true of this app today: the six values, how close
calls between them are made, how to talk with people, and, from "How the work moves", the board, the
Personal space, and "Keep it visible". The other ways of working name tools Compass doesn't have
yet, so they join the charter in the chapter that brings their tools. An agent told about a tool it
lacks will reach for it.

North's instructions gain one sentence, production's: "Work by the team's charter, which follows."

### Today

`plugins/compass/views/context/today.ts` is production's, renamed by its path:

```ts
/**
 * `context:today`: today's date and the time, after the conversation each turn (so the cached
 * prompt before it never changes): agents plan, date cards and schedule from it. In UTC, for
 * everyone, as the app on a server says it.
 */
export default (): string => {
  const now = new Date();
  const day = now.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `It's ${day}, ${now.toISOString().slice(11, 16)} UTC (${now.toISOString().slice(0, 10)}).`;
};
```

### The test

<!-- cleanup: chapter 15's commit loosens this test's turn-part assertion (the computer's context joins the turn part, before the date: it checks the last context). When the cleanup pass folds that into chapter 7, re-copy this excerpt from the tag. -->

`tests/07-charter-today.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { start } from "./kit.ts";

test("the charter is in the cached part of the prompt; today's date comes after the conversation", async (t) => {
  // Views read the wall clock (a View has no clock of its own): the test sets it.
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 24, 9, 30) });
  const { runtime, north, person } = await start(["Morning, Ana.", "It's Thursday."]);
  try {
    const ana = await person("ana");
    const { thread } = await runtime.call<{ thread: string }>(
      "chat.send",
      { in: ana.in, text: "Hi North." },
      { actor: ana },
    );
    await runtime.idle();
    t.mock.timers.tick(61 * 60_000);
    await runtime.call("chat.send", { thread, text: "What day is it?" }, { actor: ana });
    await runtime.idle();
    const [first, second] = north.sent;

    // The system part: North's instructions, then the charter, as the app's own words.
    const system = first.instructions ?? "";
    assert.match(system, /^# North\n/);
    assert.ok(
      system.indexOf("# The team's charter") > system.indexOf("Work by the team's charter"),
    );
    assert.doesNotMatch(system, /It's Thursday/);

    // The turn part: the date, after the conversation.
    const today = (at: string) =>
      `<context name="today">\nIt's Thursday, 24 December 2026, ${at}\n</context>`;
    assert.equal(first.messages.at(-1)?.text, today("09:30 UTC (2026-12-24)."));
    assert.equal(second.messages.at(-1)?.text, today("10:31 UTC (2026-12-24)."));

    // The cache: the next call starts with everything the last one had, word for word.
    assert.equal(second.instructions, first.instructions);
    assert.deepEqual(
      second.messages.slice(0, first.messages.length).map((m) => m.text),
      first.messages.map((m) => m.text),
    );
  } finally {
    await runtime.close();
  }
});
```

Two turns, an hour apart. The test checks that the charter is in the system part and the date isn't,
that each turn's date is in its turn part, and that the second call starts with everything the first
one had, word for word: the system part is the same, and the first call's messages are still there,
date included.

<!-- rc.88: if Views get the runtime's clock (`ctx.now()` from `manualClock`), today.ts reads it and the test drives the clock instead of mocking `Date`; rewrite this paragraph and the test excerpt. -->

A View has no clock of its own, so `today.ts` reads the computer's clock with `new Date()`, as
production's does. The runtime's test clock, `manualClock`, moves timers, not that. So the test
freezes `Date` itself, with `node:test`'s mock timers, and moves it an hour with `tick`.

### What Pairz guarantees

- **A stable part and a new part.** What's in the system part (instructions, the charter, who's
  here, where) is the same on every call in a conversation, so a provider's prompt cache holds. A
  turn context goes after the history, is sent only when it says something new, and stays on its
  turn's message afterwards, so the next call starts with everything the last one had.
- **The app's words, and data.** Only a context marked `instructions: true` goes in as instructions.
  Any other is wrapped in `<context name="…">`, and the model is told to treat it as information.
- **`/prompt` shows exactly what an agent would be sent now,** in its parts.

## Review it

1. **Anything that changes stays out of the system part** (reference, Views; chat's `context`
   resource): the date is a `turn` context, never in instructions. The test checks the system part
   has no date.
2. **One View per file, named by its path** (AGENTS.md: "Start a project"; the-compiler.md: "The
   files and their names"): `views/context/today.ts` is `context:today`.
3. **Shared text in `lib/`, not in a declaration folder** (the-compiler.md: "Put shared code and
   shared UI components in `lib/`… The compiler skips both"): the charter is `lib/charter.ts`.
4. **The charter says only what this app's tools do.** AGENTS.md asks for a project guide that's
   "short and true"; the same holds for what an agent is told. No tool is named that the agents
   don't have.
5. **Names match the reference and the `.d.ts`, not memory:** `ContextEntry`'s
   `{ place, agents?, instructions? }` in `pairz/plugins/agents`, and `context:<name>`.

## Check it works

```sh
npm run check
```

The new test, and the totals:

```text
✔ the charter is in the cached part of the prompt; today's date comes after the conversation (176.698667ms)
ℹ tests 14
ℹ pass 14
ℹ fail 0
```

Then look at a prompt. In the terminal (`COMPASS_ME=ana npm run terminal`), say hi, then type
`/prompt`. It shows what North would be sent now, part by part (cut short here):

```text
ana → north › Hi North.
north › You said: ana: Hi North.
ana › /prompt
── tools · north
list_boards, read_board, create_board, create_card, update_card, move_card,
request_access
── system (cached across turns)
# North

You lead this team, and people come to you first. …
You decide what we do, never what is true; evidence decides that. Work by the
team's charter,
which follows.
…
# The team's charter

## What you value

Six values; each goes wrong without the others.
…
## How the work moves

**The board carries the work, not the chat.** …
…
<context name="where">
This conversation is in ana's Personal space: only ana sees what's here.
</context>
── history (cached as it grows)
user      ana: Hi North.
assistant You said: ana: Hi North.
── turn (what's new, then kept in the history)
<context name="today">
It's Sunday, 6 December 2026, 01:56 UTC (2026-12-06).
</context>
```

`/prompt` wraps long lines at the terminal's width. `request_access` is spaces' tool, offered to
every agent in a space. `<context name="where">` is chat's own context: where the conversation is,
and who reads it.

## What this unlocks

- **One charter for the team.** Chapter 8's three new agents read it without a line of their own.
- **A prompt that stays cached.** Only the turn part changes from call to call.
- **Prompts you can review.** `/prompt` shows what an agent is told, so a change to a charter or a
  context is checked like a change to code.

## Your challenge

Change `today`'s place to `"system"` and run the test. Which assertions fail, and what would that
change cost each turn with a real model? Put it back. That's the check to make whenever an agent's
diff adds something to a prompt: does it change between calls, and if so, is it out of the system
part?

Next, North gets a team.
