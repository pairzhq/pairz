---
title: "Chapter 5: ChatGPT, Claude and Gemini, over MCP"
description: "The concierge's tools, opened to assistants outside at /mcp/salon. Each conversation is a contact with a chat of its own at the desk, under the same rules, and Sam's tab shows what they book."
section: Getting Started
order: 50
status: stable
---

# Chapter 5: ChatGPT, Claude and Gemini, over MCP

> Chapter 5 · Code: `chapter-5` · Reference: [mcp](../reference/features/mcp.md),
> [contacts](../reference/features/contacts.md),
> [A public MCP server](../guides/public-mcp-server.md)

## The pain

Your customers already ask ChatGPT, Claude and Gemini to plan their week. To be found there, the
usual path is a separate integration per assistant, each with its own copy of "what's free" and
"book it". That's the third copy of the booking logic, and the least watched.

## The problem

Assistants reach tools over MCP, the Model Context Protocol. The salon already has tools: the
concierge's. An assistant outside should get those same tools, run the same way, under the same
rules. Each conversation should reach its own bookings and nobody else's. And the desk should see
what was booked, and by which way in.

## The request

```text
Read node_modules/pairz/AGENTS.md and node_modules/pairz/docs/reference/features/mcp.md.
Open the concierge's four tools to assistants outside, as an MCP server at /mcp/salon. With no
sign-in, each conversation is a contact with a chat of its own at the desk. The app needs to know
where it is and a secret: take them as settings, from SALON_ORIGIN and SALON_SECRET in the server.
Keep dev sign-in off at a public origin. Test it through the server's own route, with no port.
```

## The solution

Pairz's `mcp` feature turns a few lines of settings into an MCP server.

### The server

`app.ts` adds `mcp` to the features, and declares a server, `salon`, among the salon's settings:

```ts
...(settings.links ? { links: settings.links } : {}),
// An MCP server at /mcp/salon, for ChatGPT, Claude, Gemini, any MCP client. No sign-in yet:
// each conversation is a contact, in a chat of its own at the desk.
mcp: {
  salon: {
    in: DESK,
    // Who calls, as the desk's chats show it.
    client: "Assistant",
    title: "The salon",
    instructions: "Book the salon's slots for the person you're helping.",
    // Only these, each with its tool:<name> View: what the concierge reads is what they read.
    tools: { list_slots: {}, my_bookings: {}, cancel_booking: {}, book: {} },
  },
},
```

- **`POST /mcp/salon`** is the server: MCP's Streamable HTTP, one JSON-RPC message a request.
- **`in`** is its space, the desk. Its conversations' chats are there, and so are their calls.
- **Only the tools it lists** are offered, as the concierge has them: their descriptions, inputs and
  annotations (`readOnly`), and `cancel_booking` with `booking.cancel`'s. Each comes with its
  `tool:<name>` View: what the concierge reads after a call is what the assistant's model reads. A
  tool listed without one stops the app from starting, so nothing is offered that a model can't read
  back.
- **`links`** is where the app is, and a secret of 32 bytes or more. Conversations' ids are made
  from it. Nothing maps them, and a stranger can't work out another's.

### Where the app is

`links` is a setting, so the server passes it in. `server.ts` takes it from the environment, with a
new secret each start unless `SALON_SECRET` says otherwise:

```ts
const port = Number(process.env.PORT ?? 8080);
// Where the app is: this machine, unless SALON_ORIGIN says (a tunnel's https address).
const origin = process.env.SALON_ORIGIN || `http://127.0.0.1:${port}`;
// What MCP's ids are sealed with: 32 bytes or more. A new one each start, unless set.
const secret = process.env.SALON_SECRET || randomBytes(32).toString("hex");
```

Settings change resources, never the list of features: `pairz gen` calls `features()` with no
settings to learn the app's names, and a feature left out there would have none. A feature missing a
setting it needs starts with that part off, and says so once at start. Dev sign-in lets anyone in by
name, so with a public origin, where it would let in anyone a tunnel forwards, it's off and its
route answers 404:

```ts
export function features(settings: Settings = {}): Feature[] {
  // Every feature, always: settings change resources, never this list. One missing a setting it
  // needs starts with that part off, and says so (dev sign-in, where the origin is public).
  return [models, chat, ...access, devSignIn, mcp, bookings, salon(settings)];
}
```

Started without `links`, the MCP server is off, and the app says so: "mcp: its servers are off until
the links resource (its origin and secret) is set".

### A conversation is a contact

There's no sign-in over MCP yet. The salon doesn't know who is behind a conversation, so it doesn't
pretend to. Each conversation is a **contact**, a customer from outside, with a chat of its own at
the desk, titled after the server's `client`, "Assistant". The rule from chapter 2 does the rest:
the conversation reaches its chat, so its bookings, and nothing else.

How a call says which conversation it's in:

- **ChatGPT** names its conversation in every call.
- **Clients that don't** (Claude Code, `curl`) are given a handle at the end of their first answer,
  `chat: …`, and pass it back as the `chat` argument. A call without one starts a new conversation.

So the desk reads "Wed 15:00, for Assistant", and the record says `contact by mcp`. Chapter 11,
coming with MCP sign-in, books for Bia herself.

### Tests, through the server's own door

`tests/ways.ts` gets its first way in: `assistant(runtime, session)`, a client that posts JSON-RPC
to `/mcp/salon` through `runtime.fetch`, naming its conversation as ChatGPT does. No port is opened.
`tests/05-chatgpt-claude-and-gemini-over-mcp.test.ts` first reads what the server lists. Since
chapter 4 made `cancel_booking` the Action itself, it's listed with `booking.cancel`'s description
and input, which is how ChatGPT learns it takes a slot:

```ts
const tools = (await one.rpc("tools/list")).result!.tools!;
const listed = tools.map((t) => t.name).toSorted();
assert.deepEqual(listed, ["book", "cancel_booking", "list_slots", "my_bookings"]);
// cancel_booking is booking.cancel itself, listed with the Action's description and input.
const cancelling = tools.find((t) => t.name === "cancel_booking")!;
assert.equal(cancelling.description, "Cancels a booking, by its slot, which frees the slot");
assert.deepEqual(cancelling.inputSchema?.required, ["slot"]);
```

Then it books from one conversation, and tries the rest from another:

```ts
const booked = await one.call("book", { slot: "wed-15" });
assert.equal(booked.text, "Booked Wed 15:00.\n\nBookings:\nWed 15:00 (wed-15), for Assistant");
// Another conversation is another contact: it reaches none of the first one's bookings.
assert.equal((await two.call("my_bookings")).text, "No bookings.");
const taken = await two.call("book", { slot: "wed-15" });
assert.ok(taken.failed);
assert.equal(taken.text, "Wed 15:00 is taken.");
const cancel = await two.call("cancel_booking", { slot: "wed-15" });
assert.ok(cancel.failed);
assert.equal(cancel.text, "No booking of yours at wed-15.");
```

"Wed 15:00 is taken." reaches the model word for word because it's a public failure (chapter 1). Any
other error would say only that the call failed. A second test keeps a handle, as `curl` does below;
a third lists a tool, `refund`, without its View, and the salon doesn't start:
`offers
"refund" without its tool:refund View`.

### Connecting an assistant

- **Claude Code**, on this machine, takes the address as it is:
  `claude mcp add --transport http salon http://127.0.0.1:8080/mcp/salon`.
- **ChatGPT** takes an app's MCP server in developer mode, and needs a public `https` address: a
  tunnel to this machine (`cloudflared tunnel --url http://127.0.0.1:8080`, say), with
  `SALON_ORIGIN` set to its address. Then the desk has no sign-in until chapter 10.
- **Claude** (the apps) takes it as a custom connector, at a public address too.
- **Gemini**: the consumer Gemini app takes custom remote MCP servers since mid-2026, with limits.
  It's English only, for eligible accounts, with "Keep Activity" on, and the user confirms every
  write. A booking from Gemini waits for that yes.

Widgets, in chapter 7, are ChatGPT's and Claude's only.

## Review it

- **The MCP server lists the tools the concierge has,** by name, and declares nothing of its own: no
  second schema, no second "book". `tools/list` shows each one's input, `cancel_booking`'s included.
- **Each listed tool has its `tool:<name>` View.** The app won't start otherwise, and a test says
  so.
- **The secret is a setting from the environment,** never in code, and 32 bytes or more.
  `.env.example` lists `SALON_SECRET` and `SALON_ORIGIN`.
- **Every feature is listed, always.** No feature is added or left out by a setting: dev sign-in
  turns itself off at a public origin, and says so.
- **The tests go through `runtime.fetch`,** the server's own route, as a client posts it: no port,
  no network.
- **Names match the reference and the `.d.ts`, not memory:** the `mcp` resource's fields (`in`,
  `client`, `tools`…) are in the reference's page for `mcp`.

## Check it works

`npm run check` ends with `ℹ pass 16`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/05-chatgpt-claude-and-gemini-over-mcp.test.ts
```

```text
✔ an assistant books as a contact, in a chat of its own, and reaches only its bookings (122.092666ms)
✔ a client that names no conversation is handed one, and keeps it by passing it back (55.483042ms)
✔ a tool the server lists needs its View, or the salon doesn't start (0.741834ms)
```

And a run. Start the salon with `npm run dev`; it prints `MCP at http://127.0.0.1:8080/mcp/salon`.
Call it as an MCP client would. A first booking:

```sh
curl -s http://127.0.0.1:8080/mcp/salon \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"book","arguments":{"slot":"wed-15"}}}'
```

```text
{"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"Booked Wed 15:00.\n\nBookings:\nWed 15:00 (wed-15), for Assistant\n\nchat: F_20TIPwaVAFh-K7BtqnZw"}]}}
```

`tools/list` shows what an assistant is offered. `cancel_booking`, from `booking.cancel`, takes a
slot, and the handle every tool takes when the client names no conversation:

```text
{"name": "cancel_booking", "description": "Cancels a booking, by its slot, which frees the slot", "inputSchema": {"type": "object", "properties": {"slot": {"type": "string", "description": "The booked slot's id: `tue-10`. A slot is booked once, so it names the booking."}, "chat": {"type": "string", "description": "This conversation's handle, from the end of its first answer (chat: …). Leave it out the first time."}}, "required": ["slot"], "additionalProperties": false}}
```

The same way, three more calls. `cancel_booking` with no handle is a new conversation, and reaches
nothing. Then `my_bookings` and `book` with the first one's handle:

```text
$ tools/call cancel_booking {"slot":"wed-15"}
{"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"No booking of yours at wed-15.\n\nchat: y4CqSoId--phrB_PqZCkIw"}],"isError":true}}
$ tools/call my_bookings {"chat":"F_20TIPwaVAFh-K7BtqnZw"}
{"jsonrpc":"2.0","id":3,"result":{"content":[{"type":"text","text":"Wed 15:00 (wed-15), for Assistant"}]}}
$ tools/call book {"slot":"thu-09","chat":"F_20TIPwaVAFh-K7BtqnZw"}
{"jsonrpc":"2.0","id":4,"result":{"content":[{"type":"text","text":"Booked Thu 09:00.\n\nBookings:\nWed 15:00 (wed-15), for Assistant\nThu 09:00 (thu-09), for Assistant"}]}}
```

With Sam's Bookings tab open meanwhile, both bookings appear on it as they're made, "for Assistant",
without a reload.

## What this unlocks

- **Presence in the assistants, from the same code.** No integration per assistant: one server, the
  same tools, the same rules.
- **Strangers, safely.** An assistant's conversation reaches its own chat and bookings. The desk
  sees everything, and knows where each booking came from.
- **Honest about who.** Until MCP has sign-in, an assistant's customer is a contact, and the record
  says so.

## Your challenge

Connect Claude Code to `/mcp/salon` and ask it to book Friday afternoon, with Sam's tab open. Then
ask it to cancel a booking it didn't make, and read what it was told.

Next, every way in at once, and one test to prove the rules held at each.
