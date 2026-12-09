---
title: "Chapter 4: Its own agent"
description: "The concierge: the salon's agent, with four tools (one of them the Action itself), a View for each that the model reads, acting for whoever it talks with. Tested with a scripted model, and talked to at the desk without a key."
section: Getting Started
order: 40
status: stable
---

# Chapter 4: Its own agent

> Chapter 4 · Code: `chapter-4` · Reference: [chat](../reference/features/chat.md),
> [Models and providers](../reference.md#models-and-providers),
> [Who may call](../reference.md#who-may-call-allow),
> [Test without an API key](https://github.com/pairzhq/pairz/blob/main/AGENTS.md#test-without-an-api-key-the-default-loop)

## The pain

A chatbot that books usually gets an API client and a service account that can do anything. Then one
customer writes "cancel Tuesday at 10" and the bot cancels it, though it was someone else's booking.
The bot never had the customer's limits. It had the database's.

## The problem

The agent should act **for** the person it talks with. It should reach what they reach, through the
same Actions, and the record should say it acted for them. A model reads differently from a person:
it wants short text, with ids it can act on. And its tests can't wait on a real model, or pay for
one.

## The request

```text
Read node_modules/pairz/AGENTS.md ("Test without an API key"),
node_modules/pairz/docs/guides/the-compiler.md ("A feature, end to end") and
node_modules/pairz/docs/reference/features/chat.md.
Give the salon an agent, the concierge, answering the desk's chats. Its tools list the free slots,
list the bookings, book in the chat it works in, and cancel: cancel is booking.cancel itself, as a
tool. Give each tool a View for what the model reads. Its model is an alias the app sets: OpenAI with
a key, Pairz's offline model without. Test it with a scripted model, for a customer and for Sam.
```

## The solution

An agent, four tools, a View for each tool, and a model you can script in tests.

### The concierge

`resources/agents.ts` declares it. Its model is an alias, `concierge`, that the app sets:

```ts
/** The salon's agent. It books for whoever it talks with, as them. The app sets its model. */
export default {
  concierge: {
    // New spaces start with it: the desk's chats are answered by it.
    default: true,
    instructions: "You book the salon's slots: list the free ones first, book only what's asked.",
    model: "concierge",
    tools: ["list_slots", "my_bookings", "cancel_booking", "book"],
  },
} satisfies Record<string, Agent>;
```

`app.ts` takes the app's settings now, which the server reads from the environment (`.env`), and
sets the alias: OpenAI with a key, Pairz's offline model without.

```ts
provider: settings.openai ? { openai: { apiKey: settings.openai } } : {},
// The concierge thinks with `concierge`, a model by its alias: tests swap in a scripted one.
model: {
  concierge: settings.openai ? { model: "openai/gpt-6-luna", effort: "low" } : "fake/echo",
},
```

`app.ts` reads no environment itself: the server passes the key in, and a test passes nothing, so
both run the same features.

### Its tools

`resources/tools.ts` holds what a model may call. Each is a thin caller of what a person uses:

```ts
/** What a model may call. What it reads back is each tool's View (views/tool/<name>.ts). */
export default {
  // Reads, as the agent's person reads.
  list_slots: tool({
    description: "Lists the salon's free slots",
    annotations: { readOnly: true },
    run: (_input, ctx) => ctx.db.collection("slot_taken").query("free"),
  }),
  my_bookings: tool({
    description: "Lists the bookings you can see from this chat",
    annotations: { readOnly: true },
    run: (_input, ctx) => ctx.db.collection("booking").query("list"),
  }),
  // The Action, given this chat, which only the tool knows: the booking goes in it.
  book: tool({
    description: "Books a free slot, in this chat",
    input: {
      type: "object",
      properties: { slot, name },
      required: ["slot"],
    },
    run: (input, ctx) => ctx.call("booking.make", { ...input, thread: ctx.thread }),
  }),
  // An Action, as a tool: its description and input are the Action's.
  cancel_booking: { action: "booking.cancel" },
};
```

- **`cancel_booking` is the Action itself.** The model is offered `booking.cancel`'s description and
  input, and the call is the Action's, as the agent. Nothing is written twice. That's why chapter 2
  made `booking.cancel` take a slot: a model knows slots, not booking ids.
- **`book` is a tool,** because it passes something the model doesn't know: the chat it works in
  (`ctx.thread`). The booking goes in that chat. Its input takes only the fields it names: Pairz
  closes a tool's input as it's offered, so a model can't slip in a `thread` of its own.
- **A tool runs as the agent, acting for whoever it works for,** where its chat is: in Bia's chat,
  the concierge for Bia; in Sam's, the concierge for Sam; both at the desk. Its reads and its
  Actions are checked against that person's reach. In Caio's chat, `booking.cancel` can't find Bia's
  booking, whatever the model was told.

### What the model reads

After each call, the model reads that tool's View, `tool:<name>`, a file each in `views/tool/`:

```ts
/** What a model reads after book: what it booked, then the bookings its person now reaches. */
export default (call: { output: string }, ctx: ViewContext) => {
  if (call.output.startsWith("Error:")) return call.output;
  const { label } = JSON.parse(call.output) as { label: string };
  return `Booked ${label}.\n\nBookings:\n${ctx.show("bookings", {})}`;
};
```

A failed call's output is its error's words (`Error: …`), and the View passes them on: a View that
threw would sink the agent's turn. The rest is short text with the ids a model acts on, the same
`bookings` and `slots` Views a test reads.

### A model you can script

`tests/kit.ts` gets the-compiler.md's scripted model ("Its tests, offline"): it plays a list of
moves, one per call, and keeps what each call sent it. `start({ moves })` points the `concierge`
alias at it, with a provider and an adapter of the test's own. The app's code doesn't change:

```ts
const script = defineFeature({
  name: "test-script",
  resources: {
    provider: { script: { adapter: "script" } },
    model: { concierge: "script/concierge" },
  },
  adapters: { llm: { script: concierge.adapter } },
});
```

Then the model can be told to do the wrong thing. In `tests/04-its-own-agent.test.ts`, Caio's
concierge is told to cancel Bia's booking:

```ts
// Caio's concierge is told to cancel Bia's slot.
await runtime.call(
  "chat.send",
  { thread: caio.thread, text: "Cancel tue-10." },
  { actor: caio.actor },
);
await runtime.idle();
assert.equal(concierge.sent[1].messages.at(-1)?.text, "No bookings.");
assert.equal(lastRead(concierge.sent), "Error: No booking of yours at tue-10.");
assert.equal(await seen(runtime, "bookings", bia.actor), "Tue 10:00 (tue-10), for Bia");
```

And when it does the right thing, in Bia's chat, the record says `agent concierge for contact …`:
the agent, acting for Bia.

### Only what its customer may call

`allow` is asked of the concierge too, and of whom it works for (chapter 2). The last test gives it
a tool that calls a staff-only Action, `salon.close` (`allow: people`). In Bia's chat the call is
refused before `salon.close` runs, and the model is told why, in the runtime's own words, so it can
tell Bia. A model reads a failure's words when they're public, and the runtime's refusals of a call
(who may call what, its input, something not there) are. At the desk, for Sam, the same tool runs:

```ts
// In Bia's chat it works for a customer, whom `people` doesn't let in: so neither is it.
const bia = await customer(runtime, "Bia");
await runtime.call(
  "chat.send",
  { thread: bia.thread, text: "Close Friday." },
  { actor: bia.actor },
);
await runtime.idle();
// salon.close never ran, and the model is told why, to tell Bia.
assert.equal(await closed(), 0);
assert.equal(lastRead(concierge.sent), 'Error: agent concierge may not call "salon.close".');
// At the desk it works for Sam, staff: the same tool runs.
await runtime.call("chat.send", { in: DESK, text: "Close Friday." }, { actor: sam });
await runtime.idle();
assert.equal(lastRead(concierge.sent), '{"closed":"fri"}');
assert.equal(await closed(), 1);
```

`closed()` counts `salon.close`'s completions on the record. Any other error a tool throws (a bug, a
provider's `401`) reaches the model only as "Something went wrong running that tool", its real words
logged on the server.

`salon.close` is the test's own Action, not the app's, so its tool calls it by a plain string: the
app's checked names (`pairz-env.d.ts`) list only the app's.

## Review it

- **A tool that is only an Action is `{ action }`,** not a `tool()` that repeats the Action's schema
  and looks the booking up itself. AGENTS.md: "A tool can be an Action, by name".
- **Every tool has its `tool:<name>` View,** short text with ids, and passes a failure's words on.
  Over MCP (chapter 5), a tool without one stops the app from starting.
- **No tool reads or writes as anyone but its agent's person:** no `ctx.as(…)`, no grant, no service
  account.
- **The model is an alias,** set in `app.ts` from settings. `app.ts` reads no environment.
- **The tests script the model** and need no key: `npm test` runs offline, in the agent's sandbox as
  in yours.
- **Names match the reference and the `.d.ts`, not memory:** `tool`, `Agent`, `LlmAdapter`,
  `ctx.thread` are chat's and the models feature's.

## Check it works

`npm run check` ends with `ℹ pass 13`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/04-its-own-agent.test.ts
```

```text
✔ the concierge books for a customer, in her chat, and the record says for whom (128.294875ms)
✔ whatever the model asks, it reaches only what its customer does (74.296167ms)
✔ staff ask the same concierge at the desk, and it reaches every booking there (43.694417ms)
✔ the concierge calls only what whoever it works for may (90.763416ms)
```

And a run, without a key. `npm run dev`, sign in as `sam` at http://127.0.0.1:8080/space/desk, press
Book beside Tue 10:00 on the Bookings tab, then start a chat (New chat) and send "Show my bookings".
Pairz's offline model calls the first of the agent's tools your message names, with no input, and
answers with what it read:

```text
concierge
Used my_bookings
The tool says: Tue 10:00 (tue-10), for a walk-in
```

"list slots" runs `list_slots` the same way. "book" runs `book` with no slot, and the concierge
reads the refusal: `Error: book input: Instance does not have required property "slot".` That's also
why `book` comes last in the agent's tools: "my bookings" names it too. With `OPENAI_API_KEY` in
`.env` (see `.env.example`), the concierge books what you ask for.

## What this unlocks

- **Tool, Action, the world.** The model calls a tool, the tool calls an Action, and the Action is
  the only thing that changes anything.
- **An agent with its customer's limits.** Tell it anything: it reaches what the person it works for
  reaches, calls only what they may, and the record says so.
- **Tests without a model.** A script plays the model's part, offline, in milliseconds.

## Your challenge

Give the concierge a tool, `next_free`, that books the first free slot from a given day on. Write
its `tool:next_free` View, and a test where the script calls it for a customer. Is it an Action, or
a tool that calls `booking.make`? Decide before your agent does, and check its diff agrees.

Next, the same tools open to ChatGPT, Claude and Gemini.
