---
title: "Chapter 8: East, South and West"
description: "North gets a team: production Compass's East, South and West, each with its own job and model alias. North asks two of them in one step and resumes once, in the open, and an agent reads only the conversations everyone where it works could read."
section: Build Compass
order: 80
status: stable
---

# Chapter 8: East, South and West

> Part 2 · Code: `chapter-8` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [chat](../../reference/features/chat.md), [chat on the web](../../reference/features/chat-web.md),
> [chat channels](../../reference/features/chat-channels.md)

## The pain

One agent asked to do everything does each part halfway. It decides, builds, checks its own work and
untangles a hard choice in one breath, and it grades itself.

Setups with several agents often fix that with a hidden graph: agents call each other in code nobody
sees, and the person gets a summary. Nobody can tell who said what, or whether the checking happened
at all.

## The problem

You want a small team with distinct jobs. You want them to ask each other in the open, in the
conversation, and to work at the same time when their questions don't depend on each other. North
should resume once, with every answer in. And an agent reading other conversations should read only
what everyone in its own conversation could read.

## The request

```text
Read node_modules/pairz/AGENTS.md and the chat, chat-web and chat-channels feature pages
(agents, `send_message`, `list_conversations`, `read_conversation`, `chat.channels`). Make the
team production Compass's four: North, East, South and West, each on its own model alias, every
one a member of new spaces, North answering new chats, all with chat's three tools and the
board's six. Threads are channels (`chat: { channels: true }`, `chatChannels` in the browser).
Test that North asks two teammates in one step and resumes once, and what it may read.
```

## The solution

Five files change: `git diff chapter-7 chapter-8`.

### The four

`features/compass/resources/agents.ts` now holds production Compass's four agents, word for word,
with three lines cut because they name tools this app doesn't have yet:

| Agent | Its job                                                                   | Cut until                     |
| ----- | ------------------------------------------------------------------------- | ----------------------------- |
| North | decides: sets the goal, makes the call, brings in others when they matter | looking things up: chapter 14 |
| East  | builds the smallest real version, so a result settles it                  | the computer: chapter 15      |
| South | checks what the work depends on against reality                           | the web and computer: 14–15   |
| West  | finds the question a tangled decision turns on, and recommends            | nothing                       |

They share one list of tools:

```ts
/**
 * What the team works with: messages to one another and to people, other conversations here (all
 * chat's), and the board's tools (the board feature's), by name.
 */
const TOOLS = [
  "send_message",
  "list_conversations",
  "read_conversation",
  "list_boards",
  "read_board",
  "create_board",
  "create_card",
  "update_card",
  "move_card",
];
```

Each agent ends the same way, with its own alias:

```ts
model: "east",
tools: TOOLS,
default: true,
```

- **Each names its own model alias.** `app.ts` has set `north`, `east`, `south` and `west` since
  chapter 1, so no setting changes. With a key, each thinks with its own model and effort.
- **All four are `default`.** Each joins every new space, and North, the first, is its default
  responder.
- **Their tools are names.** Chat's `send_message`, `list_conversations` and `read_conversation`,
  and the board's six. No tool code is written here.
- **Each says what it's for, in its `description`.** That's what a person reads when choosing whom
  to ask, and what North reads when choosing a teammate.

### How they ask each other

`send_message` is chat's. North sends one message to one or more teammates, and it lands in the
conversation, for everyone there to see. The charter gains production's paragraph on it, now that
the tool exists. Its start, as the agents read it:

```text
**Asking another agent.** `send_message` asks one teammate (North, East, South, West, or any
other agent in this space) for one bounded contribution, visibly in the conversation.
- Send questions that don't depend on each other in the same step: teammates work in parallel,
  and you resume once every reply is in. Ask in turn only when a question needs an earlier answer.
```

It also gains "Other conversations here" (`list_conversations`, `read_conversation`: read them
instead of asking people to repeat themselves), and, in the Personal space paragraph, how
`send_message`'s `thread` reaches a conversation in another space.

### Channels

`features/compass/resources/chat.ts` sets one of chat's settings:

```ts
/**
 * Chat, as Compass has it: a space's threads are channels, named, few and long-lived (the browser
 * shows them so: `chatChannels`, front.ts). Agents are told, and open new ones only when asked.
 * Every shared space starts with "general", made as the space is.
 */
export default { channels: true, starter: "general" };
```

It's a product choice, so it lives in the compass feature. `front.ts` adds `chatChannels` after
`chatWeb`, so the browser shows a space's threads as named channels.

### The tests

`tests/08-team.test.ts` scripts North only. East and South answer with the offline model, which is
enough to show how the asking works. The first test:

```ts
const ask = {
  to: ["east", "south"],
  text: "Can the post ship Friday? East: what's left to build. South: what could break.",
};
const { runtime, store, north, person, space } = await start([
  { tool: "send_message", input: ask },
  "Friday holds: East builds the page, South checks the links.",
]);
```

```ts
// One message to both, and a reply from each, working at once.
const messages = (await store.events(0))
  .filter((e) => e.type === "message.created")
  .map((e) => e.data.doc as { _id: string; from: string; to?: string[]; replyTo?: string });
const asked = messages.find((m) => m.from === "north" && m.to?.includes("east"));
assert.deepEqual(asked?.to, ["east", "south"]);
const replies = messages.filter((m) => m.replyTo === asked?._id).map((m) => m.from);
assert.deepEqual(replies.sort(), ["east", "south"]);

// North was called twice: the step that asked, and once more with both answers in.
assert.equal(north.sent.length, 2);
```

The second puts Bruno's message in a Launch conversation and Ana's in Ops, a space Ana reaches but
North isn't working in. Then, in a new Launch conversation, North reads both:

```ts
assert.match(north.sent[3].messages.at(-1)?.text ?? "", /The venue is booked for Friday\./);
// Ana reaches Ops, but North works in Launch: what it reads, everyone in Launch could read.
assert.equal(
  north.sent[4].messages.at(-1)?.text,
  `No conversation "${budget.thread}" that you can read.`,
);
```

`read_conversation` answers a refusal in words, as its result, not as an `Error:`. Both reach the
model; not every refusal starts with `Error:`.

### What Pairz guarantees

- **Asking several at once, resuming once.** `send_message` with `to: ["east", "south"]` is one
  message to both. North's turn pauses once its step's tools have run, and resumes when every
  message it sent has a reply. North is called exactly twice.
- **Agents talk in the open.** The ask and both replies are messages in the conversation, each reply
  answering North's, on the record as each agent's, for Ana.
- **An agent reads what everyone where it works could read.** In Launch, North reads Launch's other
  conversation. A conversation in Ops is "No conversation … that you can read.", though Ana reaches
  Ops. No code of Compass's decides that.

## Review it

1. **Agents name a model alias, and the app sets it** (AGENTS.md: "Settings are resources, not code…
   Agents name a model alias that the app sets").
2. **An agent's tools are names of the `tools` resource** (the-compiler.md's agent, in "A feature,
   end to end"). No tool code in this diff.
3. **What an agent is told is true.** No tool is named in its instructions or the charter that it
   doesn't have: the cut lines come back with their tools.
4. **An agent tells a conversation only what everyone in it could see** (AGENTS.md, the rule of the
   same name). The second test checks it; nothing in the diff should work around it.
5. **Names match the reference and the `.d.ts`, not memory:** `send_message`'s `to` (one name or a
   list), `read_conversation`'s `conversation`, `chat.channels`, `chatChannels`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ North asks East and South in one step, and resumes once, with both answers (311.513917ms)
✔ North reads another conversation of its space, not one of a space it isn't working in (134.480208ms)
ℹ tests 18
ℹ pass 18
ℹ fail 0
```

What North was sent when it resumed (ids out). Its step, the tool's answer, then both replies:

```text
[user] Ana: Can we ship Friday?
[user] <context name="elsewhere">…
[assistant] (its step: the send_message call)
[tool] Sent to east, south; you'll have every reply before you continue.
[user] east: You said: north: Can the post ship Friday? East: what's left to build. South: what could break.
[user] south: You said: north: Can the post ship Friday? East: what's left to build. South: what could break.
```

In the terminal (`COMPASS_ME=ana npm run terminal`), `/agents` lists the team, and `@east` asks one
directly:

```text
ana → north › Hi North.
north › You said: ana: Hi North.
ana › /agents
  @east East — Ask East when building it is the fastest way to know, …
● @north North — Ask North to set the goal, make a decision, or settle a disagreement …
  @south South — Ask South to check something the work depends on against reality: …
  @west West — Ask West when an important decision is tangled: …
/agent <Name>: <what it does> makes one; /default <name> chooses the default responder.
ana → east › @east what is left to build?
east › You said: ana: @east what is left to build?
```

On the web (`npm run dev`), home opens your Personal space's `#general` channel, with "Add channel"
and "All channels" in the sidebar and "Message North" in the composer. A space's tabs are now
Channels, Board and Settings.

Without a key every agent echoes, so the four sound alike. Their instructions make the difference
only with a real model: with `OPENAI_API_KEY` set, ask North "Can we ship on Friday?" in a space
with a board, and watch whom it asks.

## What this unlocks

- **A team, in the open.** Each agent has one job, and every question between them is a message
  anyone in the conversation can read.
- **Parallel work without code.** Questions that don't depend on each other go out in one step.
- **The same rule for reading.** What an agent reads from other conversations is limited by where it
  works, as a person's reads are by what they reach.

## Your challenge

Ask in turn. Write a test where North asks East first, then asks South with East's answer, because
the second question depends on the first. Script North's three moves. How many times is North
called, and what does the record show about who answered whom? Review the test your agent writes:
does it check the order of the replies, or only that both came?

Next, what the org tells its agents.
