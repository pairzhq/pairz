---
title: "Chapter 12: Memory"
description: "Pairz's memory, configured as production Compass has it: what the team remembers lives in a space, under the same rule, on the record. Recall by words offline and by meaning with a key, memories that arrive on their own from the cheap model, and screens where people see them."
section: Build Compass
order: 120
status: stable
---

# Chapter 12: Memory

> Part 3 · Code: `chapter-12` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [memory](../../reference/plugins/memory.md),
> [memory extraction](../../reference/plugins/memory-extraction.md),
> [memory on the web](../../reference/plugins/memory-web.md),
> [memory in the terminal](../../reference/plugins/memory-terminal.md)

## The pain

An agent that forgets everything between chats makes people repeat themselves: how they like their
updates, who runs what, what was decided last month. The opposite is worse. An agent that quietly
keeps everything, guesses included, in a store nobody can see, can't be corrected, and may carry
what one person said into another person's chat.

## The problem

You want memories as data, in a space, under the same rule as the board and the documents. An agent
writes one with a tool, on the record. It finds one by its words offline, and by meaning with a key.
With a real model, memories can also arrive on their own from what was said. And people can see
what's kept.

## The request

```text
Read node_modules/pairz/AGENTS.md and the memory, memory-extraction, memory-web and
memory-terminal plugin pages. Add `memory` after `history` (recall by words offline, OpenAI's
embeddings with a key), and `memoryExtraction`, its extractor the `cheap` alias with a key and
the offline model without; `memoryWeb` in the browser and `memoryTerminal` in the terminal; production's two charter paragraphs on memory. Test that what's remembered in one chat
is recalled in another, and extraction through a scripted cheap model.
```

## The solution

Six files change: `git diff chapter-11 chapter-12`.

### memory, configured

`app.ts` adds `memory` and `memoryExtraction` after `history`. The list is the same with a key or
without: settings change resources, never the list.

```ts
history,
memory,
memoryExtraction,
```

The settings plugin gives memory production Compass's settings, with or without a key:

<!-- rc.89: if a plugin that misses a setting starts with that part off, the offline extractor may become "none" rather than `fake/echo`; rewrite the excerpt and the second bullet. -->

```ts
// Recall by meaning with OpenAI's embeddings; offline, by words. Memories that arrive on
// their own, by the cheap model; offline, by Pairz's offline model, which finds none.
memory: {
  embedder: openai
    ? { model: "openai/text-embedding-3-small", dimensions: 512 }
    : "hash/words",
  extractor: openai ? "cheap" : "fake/echo",
},
```

- **Recall by meaning with a key, by words without.** `hash/words` is Pairz's offline embedder: it
  matches words, so tests and a keyless run still recall.
- **Extraction by the cheap model with a key, by the offline model without.** The offline model
  finds nothing to keep, and fails at nothing: a keyless run of seven messages made no memory and no
  failure. It isn't the `cheap` alias offline, because the tests script `cheap` for chapter 11's
  summaries, and extraction would take that script's answers.

### Nothing to add for the rule or the tools

Two things the app doesn't do:

- **No `shared` entry for memories.** The memory plugin declares it itself; its page says the access
  rules cover `memory`. Read a plugin's page before adding a rule it already has.
- **No tools in the agents' lists.** The memory plugin offers `remember`, `recall` and `forget` to
  every agent. As chapter 10 put it: Pairz's plugins offer their tools to every agent; you list your
  own plugin's tools.

### Where people see them

`front.ts` adds `memoryWeb`, a space's Memories tab, after `chatChannels`. `terminal.ts` adds
`memoryTerminal`, so `/memories` lists what's kept.

### What the agents are told

The charter gains production's two paragraphs on memory, after the Personal space's. Everything they
name now exists, `zoom` included. As the agents read them:

```text
**Memory** (`remember`, `recall`, `forget`): only lasting context the person has confirmed
and that will matter later, never the task: plans, decisions and blockers go on the board or in
the document. Never a guessed trait; nothing sensitive unless they ask. Correct a wrong memory
instead of adding one that contradicts it.

**Look before you say it's missing.** Before you say you don't know something, don't have it, or
can't go on without it, look for it: `recall`, the board and the documents, earlier in this
conversation (`zoom`), and the other conversations here. Ask only for what none of them has.
```

Pairz adds its own lines on memory to every agent's prompt as well: look before saying you don't
know, and remember what will matter, in one sentence that stands alone.

### The tests

`tests/12-memory.test.ts` has two tests. In the first, North remembers in one chat:

```ts
// Kept where it was learned (Ana's Personal space), on the record as North's, for Ana.
const kept = (await store.events(0)).find((e) => e.type === "memory.created");
assert.equal((kept?.data.doc as { text: string; in: string }).text, note);
assert.equal((kept?.data.doc as { in: string }).in, ana.in);
assert.equal(kept?.actor?.id, "north");
assert.equal(personOf(kept?.actor), "ana");
```

and recalls it in another:

```ts
// Another chat, another day: North looks before it says it doesn't know.
script.push({ tool: "recall", input: { query: "launch updates" } }, "Three bullet points.");
const later = { in: ana.in, text: "How do I like my updates?" };
await runtime.call("chat.send", later, { actor: ana });
await runtime.idle();
assert.match(
  north.sent[3].messages.at(-1)?.text ?? "",
  /Ana wants launch updates as three bullet points\./,
);
```

What North reads from `recall` says when each memory was learned:
`- Ana wants launch updates as three bullet points. [mp8papg] (learned 2026-12-06)`.

The second test points the app's extraction at the scripted cheap model, extracting every two
messages with no wait:

```ts
// The app's extraction on the scripted cheap model, every two shared messages.
const extraction = definePlugin({
  name: "extraction",
  resources: { memory: { extractor: "cheap", every: 2, quiet: 0 } },
});
const found = { text: "Ana runs marketing at the studio.", about: "Ana", core: true };
const { runtime, store, cheap, person } = await start(["Hi Ana."], {
  cheap: [JSON.stringify({ memories: [found] })],
  plugins: [extraction],
});
```

After one exchange, the cheap model was asked once, with Ana's words in what it read, and its memory
was kept.

### Who's on the record

Two kinds of memory, two ways the record names them:

- **A memory an agent keeps** with `remember` is on the record as North for Ana, and the memory says
  `by: "north"`, with the conversation and message it came from.
- **A memory that arrives on its own** is on the record as the message's actor: North for Ana, when
  the conversation's last word was North's. The memory itself says `by: "memory"`: the extractor
  wrote it. So the record tells you whose conversation it came from, and the memory tells you no
  agent chose to keep it.

### What Pairz guarantees

- **A memory lives where it was learned.** Here, in Ana's Personal space, so only she and her agents
  reach it. Recall searches where the conversation is; from a Personal space, everywhere its person
  reads.
- **Remembering is a write like any other.** It's on the record, as whoever kept it, for whom.
- **Recall says when.** Each memory found says the day it was learned.
- **Extraction reads what was said, with what's already known.** The cheap model gets what's known
  and the latest messages, and answers with what's worth keeping.

## Review it

1. **Settings depend on the environment only in the settings plugin** (AGENTS.md: "Settings are
   resources, not code"). The embedder and the extractor change with the key; no plugin reads it.
2. **The list doesn't change with the key** (AGENTS.md: settings "choose resources…, never which
   plugins `app.ts` lists"). `memoryExtraction` is always listed; the key chooses its extractor.
3. **The rule at the data is the plugin's own** (AGENTS.md: "Rules at the data, `shared` first"). No
   `shared` entry for `memory`: the plugin has it.
4. **Pairz's plugins offer their tools; you list your own.** No memory tools in the agents' lists.
5. **The charter names only tools that exist,** and names match the reference, not memory:
   `memory.{embedder, extractor, every, quiet}`, `remember { text, about }`, `recall { query }`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ North remembers in one chat, and recalls it in another (203.387041ms)
✔ with an extractor, memories arrive on their own: here, from the scripted cheap model (59.588083ms)
ℹ tests 24
ℹ pass 24
ℹ fail 0
```

In the terminal, offline (`COMPASS_ME=ana npm run terminal`):

```text
ana → north › recall what you know about me
  ⚙ north: recall → Give a query to search, or a memory's […
north › The tool says: Give a query to search, or a memory's [id] as source.
ana › /memories
Nothing remembered yet.
```

The offline model calls a tool with no input, so `remember` and `recall` do nothing useful in a
keyless chat; the tests are the check. With a key, say "Remember that I want updates as three
bullets" in one chat, ask "How do I like my updates?" in another, then type `/memories`.

## What this unlocks

- **Agents that don't make people repeat themselves.** What matters is kept, in the space it was
  learned in.
- **Memory people can see.** The Memories tab and `/memories` show what's kept. Asked, an agent
  forgets a wrong one (`forget`), and a person can move one to another space.
- **Two actors, told apart.** The record and the memory say who kept it, and whether an agent chose
  to.

## Your challenge

Ask North, with a key, to remember something in a shared space, then ask about it from Bruno's
Personal space, and from Ana's. Which recall finds it, and why? Then find it in the space's Memories
tab, and ask North to forget it. What does the record say about the forgetting?

Next, skills and routines.
