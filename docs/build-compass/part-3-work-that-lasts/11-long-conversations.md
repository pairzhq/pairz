---
title: "Chapter 11: Long conversations"
description: "Pairz's history, configured as production Compass has it: a channel's older messages become an outline written by the cheap model, its recent tail goes whole, and zoom opens any line again, down to the message. The prompt stays bounded, and nothing is lost."
section: Build Compass
order: 110
status: stable
---

# Chapter 11: Long conversations

> Part 3 · Code: `chapter-11` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [history](../../reference/features/history.md),
> [models and providers](../../reference.md#models-and-providers)

## The pain

Compass's channels live for weeks. Send a long conversation to the model whole, and every turn costs
more, until it doesn't fit at all. Cut the old messages, and the agent forgets what was decided. A
summary that replaces the messages loses the details for good: the date someone gave, the exact
words of a decision.

## The problem

You want the prompt to stay bounded however long the conversation gets. Older messages should be
summarized, by a cheap model, into an outline the agent reads before the recent messages, which stay
whole. Anything in the outline should open again, down to the original message. And the prompt
should change in steps, not every turn, so the cache keeps working.

## The request

```text
Read node_modules/pairz/AGENTS.md and the history feature page. Add `history` after `chat`, with
production Compass's settings: the `cheap` alias as its summarizer, a tail of 8,000–24,000
estimated tokens and an outline of 24,000–48,000 bytes. Test, with small sizes and a scripted
summarizer, that a long conversation sends the model the outline and the tail, and that `zoom`
opens a line down to a message.
```

## The solution

Four files change: `git diff chapter-10 chapter-11`.

### history, configured

`app.ts` adds `history` right after `chat`, and the settings feature gives it production Compass's
settings:

```ts
// A channel lives for weeks: its older messages summarized by the cheap model into an
// outline, its recent tail whole, so a busy one stays well under 100k tokens a turn.
history: { summarizer: "cheap", tail: [8_000, 24_000], outline: [24_000, 48_000] },
```

- **The summarizer is an alias.** `cheap` has been set since chapter 1: `fake/echo` offline, a small
  OpenAI model with a key. The history feature never names a model.
- **The tail is the recent messages, whole.** It grows to its top size, 24,000 estimated tokens,
  then the oldest leave until it's down to 8,000. It moves in steps, so the prompt's start doesn't
  change every turn.
- **The outline is the rest, as lines.** Each line says which messages it covers, `id+n|text`: the
  `n` messages from `id` on. Lines merge as plain text while they fit; the cheap model writes a line
  only when two must become one shorter line.
- **`zoom` opens a line.** It's offered to an agent once its conversation has an outline: no agent
  lists it.

There's no charter change. The outline explains itself in the prompt, and the charter names `zoom`
in chapter 12, with memory.

### The test

`tests/kit.ts` can now put the `cheap` alias on a script of its own, beside North's:

```ts
const cheap = scripted(options.cheap ?? []);
const script = defineFeature({
  name: "test-script",
  resources: {
    provider: { script: { adapter: "script" }, cheap: { adapter: "cheap" } },
    model: { north: "script/north", ...(options.cheap ? { cheap: "cheap/cheap" } : {}) },
  },
  adapters: { llm: { script: north.adapter, cheap: cheap.adapter } },
});
```

`tests/11-long-conversations.test.ts` makes the sizes small, so a dozen messages make a long
conversation:

```ts
/**
 * A thread's lines, tail and outline kept small, so a dozen messages make a long conversation. The
 * history holds the conversation alone: a context another feature adds to each turn would take room
 * of its own (the computers' `computer`, once agents have a computer's tools), so it's left out.
 */
const small = defineFeature({
  name: "small-history",
  resources: {
    history: { line: 200, tail: [60, 120], outline: [400, 800] },
    context: { computer: null },
  },
});
```

It also leaves out a context Pairz adds to each turn once agents have a computer's tools (chapter
15): the test measures the history, and that context would take room of its own.

Ana sends twelve messages, and North answers each. The cheap model is scripted with the lines it
writes. Then the test reads North's twelfth call:

```ts
// North's last call: the outline (the cheap model's three lines, then lines of messages too
// new to summarize), and after it the tail, whole.
assert.equal(cheap.sent.length, 3);
const [outline, ...tail] = north.sent[11].messages.map((m) => m.text);
assert.match(outline ?? "", /^Earlier in this conversation, summarized, oldest first\./);
// Lines merge as text while they fit a line; the cheap model writes one when they don't.
const lines = (outline ?? "").split("\n").filter((line) => /^\d+\+\d+\|/.test(line));
assert.deepEqual(lines.slice(0, 2), [`0+8|${LINES[0]} ${LINES[1]}`, `8+4|${LINES[2]}`]);
assert.match(outline ?? "", /\n14\+1\|Ana → north: Step 8: /);
assert.equal(tail[0], "Noted, step 8.");
assert.equal(tail.at(-1), "Ana: Step 12: the launch needs it done, with an owner and a date.");
assert.ok(north.sent[11].tools?.some((t) => t.name === "zoom"));
```

Then North zooms, once into the first line and once down to a message:

```ts
// North zooms: a line opens into the two it was made from, then down to a message, whole.
replies.push(
  { tool: "zoom", input: { id: 0, n: 8 } },
  { tool: "zoom", input: { id: 0, n: 1 } },
  "Step 1 was the first.",
);
await runtime.call("chat.send", { thread, text: "What was step 1?" }, { actor: ana });
await runtime.idle();
assert.equal(north.sent[13].messages.at(-1)?.text, `0+4|${LINES[0]}\n4+4|${LINES[1]}`);
assert.match(north.sent[14].messages.at(-1)?.text ?? "", /Step 1: the launch needs it done/);
// Every line the summarizer was asked for, it wrote: none failed and was tried again.
assert.equal(cheap.sent.length, LINES.length);
```

The last check matters. A summarizer whose script runs out doesn't fail the test: its work is
retried, and the test only gets slower. Counting its calls catches that.

### The test is the check

There's no real run of this chapter at production's sizes. Offline, Pairz's model answers at a
typing pace, so growing a conversation to a 24,000-token tail would take a long time. In a try, 120
long messages sent over REST still showed no outline after 90 seconds. So this chapter's check is
the test, at small sizes, with the real history feature, its outline and `zoom`, and scripted models
only at the edges. With a key, the cheap model writes real lines in a real channel.

### What Pairz guarantees

- **The prompt stays bounded.** As the tail grows past its top size, messages leave it, whole, and
  become lines of an outline sent before it.
- **The cheap model works only when it must.** Lines merge as text while they fit (`history.line`,
  512 bytes unless set); the summarizer writes a line only when two must become one shorter.
- **Nothing is lost.** `zoom(id, n)` opens a line into the two it was made from, and `zoom(id, 1)`
  gives a message, or an agent's step, whole.
- **The cache keeps working.** The tail moves in steps, so the prompt's start stays the same between
  them.

## Review it

1. **Settings are resources** (AGENTS.md: "Settings are resources, not code"). The summarizer is an
   alias and the sizes are data, in the settings feature.
2. **A cheap model for summaries, named by alias** (reference, "Models and providers"). A wrong one
   fails at start, as chapter 1's guarantees say.
3. **Pairz's feature, configured.** `history` comes from `pairz/features/history` (AGENTS.md, "Entry
   points"), with its settings. No history code in the diff.
4. **The test fakes only the edges** (AGENTS.md, "Test without an API key": "fakes only where it
   meets the world"). Two scripted models; the history, its outline and `zoom` are the real ones.
5. **Names match the reference, not memory:** `history.{summarizer, line, tail, outline}`, and
   `zoom { id, n }`.

## Check it works

```sh
npm run check
```

The new test, and the totals:

```text
✔ a long conversation sends the outline and the tail; zoom opens a line to the message (527.175125ms)
ℹ tests 22
ℹ pass 22
ℹ fail 0
```

North's twelfth call starts with this outline:

```text
Earlier in this conversation, summarized, oldest first. Each line is id+n|text: … zoom(id, n) opens a line into the two it was made from; zoom(id, 1) gives a message or a step whole.
<chat>
0+8|Ana asked for launch steps 1 and 2, … North noted them. Ana asked for launch steps 3 and 4, … North noted them.
8+4|Ana asked for launch steps 5 and 6, … North noted them.
12+2|Ana → north: Step 7: the launch needs it done, with an owner and a date. north → Ana: Noted, step 7.
14+1|Ana → north: Step 8: the launch needs it done, with an owner and a date.
</chat>
```

Then comes the tail, whole, from "Noted, step 8." to "Ana: Step 12: …". The first two lines are the
cheap model's: two of its lines merged as text into `0+8`. The last two are messages too new to
summarize, quoted.

## What this unlocks

- **Channels that last.** A busy channel stays well under 100,000 tokens a turn, for weeks.
- **An agent that can look back.** `zoom` brings any old message back whole, so a summary never has
  to be trusted blindly.
- **Cheap work done by a cheap model.** The `cheap` alias does the summaries; chapter 12 gives it
  memory notes too.

## Your challenge

Give the summarizer one line fewer than it needs: drop the last of `LINES`, and run the test. Which
assertion fails, and how long does the run take? That's the failure the final count is there to
catch. Then ask your agent to make the test pass again, and review what it changes: the script, or
the assertions? Only the first keeps the test honest.

Next, memory.
