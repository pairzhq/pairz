---
title: "Chapter 6: Every way in, one record"
description: "Developer keys and a public MCP server. A script with Ana's key finishes the card North added and Ana started, through the same card.move; another script watches it live; an assistant outside reads the board over MCP and can't write. The record names North for Ana, Ana, and her key."
section: Build Compass
order: 60
status: stable
---

# Chapter 6: Every way in, one record

> Part 1 · Code: `chapter-6` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [REST and the client](../../guides/rest-and-the-client.md),
> [a public MCP server](../../guides/public-mcp-server.md), [api](../../reference/plugins/api.md),
> [mcp](../../reference/plugins/mcp.md)

## The pain

Every new way into an app tends to bring a copy of its rules. The API gets its own permission
checks. A script runs as an "integration user" that can do anything. An MCP server for assistants is
a thin wrapper over the database. Each copy drifts from the others. And when a card has moved,
nobody can say whether a person, an agent or a script moved it.

## The problem

You want scripts and outside assistants to be more callers of the same app:

- a script acts as the person whose key it holds, only in the key's space, only with what the key's
  scope lists, through the same Action as the page;
- a script can watch the board and see each change as it's committed;
- an assistant outside Compass reads what's public, and can't write;
- one record says who did each thing, and no line of code writes it.

## The request

```text
Read node_modules/pairz/AGENTS.md, rest-and-the-client.md (the endpoints, keys, the client),
public-mcp-server.md, and the api and mcp plugin pages. Add Pairz's `api` (developer keys) and
`mcp` plugins; without `links`, no roadmap server. Make a public, read-only MCP server,
`roadmap`, over the space `roadmap`, offering the board's read tools. Write `scripts/move.ts`
(REST, `Authorization: Bearer`) and `scripts/watch.ts` (`connect` and `watch`). Test one scenario
where Ana's page, North, her key and an assistant over MCP each act on one card, and the record
says who did what.
```

A **developer key** is a secret a person makes in a space, to let code act as them there. **MCP** is
the protocol AI assistants use to call an app's tools. A **public** MCP server is one anyone may
call, with no sign-in.

## The solution

Twelve files change: `git diff chapter-5 chapter-6`.

### Keys, and MCP, in app.ts

`Settings` gains `links`:

```ts
/**
 * Where the app is, and a secret of 32 bytes or more its links and MCP's ids are made with.
 * Without it, there's no MCP server.
 */
links?: { origin: string; secret: string };
```

and the list of plugins gains `api` and `mcp`:

```ts
/**
 * Every plugin Compass runs, in order: the server, the terminal and the tests run this list.
 * Settings change resources, never the list: `pairz gen` reads it with none.
 */
export function plugins(settings: Settings = {}): Plugin[] {
  return [models, chat, ...access, devSignIn, api, mcp, board, compass, settingsPlugin(settings)];
}
```

<!-- rc.89: if a plugin that misses a setting starts with that part off, the `mcp: { roadmap: null }` line in the third bullet below may go; rewrite that bullet and its excerpt. -->

- **`api` gives people developer keys,** and lets a request carrying one act as its person.
- **The list is the same whatever the settings.** Settings choose resources, never which plugins
  `app.ts` lists: `pairz gen` calls `plugins()` with no settings, and a plugin listed only with one
  would have no checked names.
- **Without `links`, the settings remove the roadmap.** The `mcp` plugin makes its ids with the
  links' secret, so a server needs `links`, even a public one that keeps nothing. The settings
  plugin puts `links` in the resources when it's given, and otherwise takes the roadmap out:

  ```ts
  // MCP's ids are made with the links' secret: without links, the roadmap isn't served.
  ...(settings.links ? { links: settings.links } : { mcp: { roadmap: null } }),
  ```

  The terminal and the tests run without `links`, so they run with no roadmap. Without that line,
  the runtime refuses to start: `mcp needs the links resource …`.

`server.ts` passes `links` in: this machine's address, and `LINKS_SECRET` from the environment, else
a new random secret each start. A public server keeps nothing, so nothing is lost on a restart.

```ts
links: {
  origin: `http://127.0.0.1:${port}`,
  secret: process.env.LINKS_SECRET || randomBytes(32).toString("hex"),
},
```

`front.ts` adds `apiWeb`, so a person makes a key in the browser, in a space's Settings, under API.
`.env.example` names `LINKS_SECRET` and `COMPASS_KEY`, and the project's `AGENTS.md` gets one line
on `scripts/` and the key.

### The public roadmap

`plugins/compass/resources/mcp.ts`:

```ts
/**
 * Compass's public roadmap: an MCP server anyone may call (`/mcp/roadmap`), that keeps nothing and
 * writes nothing (`public: true`). Its tools are the board's that only read; what they read is
 * what the public reaches: the space `roadmap`, once its manager makes the public a viewer.
 */
export default {
  roadmap: {
    in: "roadmap",
    public: true,
    title: "Compass roadmap",
    instructions:
      "Compass's public roadmap: read its board to say what's planned and where it stands.",
    tools: { list_boards: {}, read_board: {} },
  },
};
```

- **It's Compass's decision,** which space anyone may read, so it lives in the compass plugin, not
  in the board.
- **A public server runs each call as the public,** `{ kind: "public", id: "" }`, in its space. It
  keeps nothing: no contact, no chat, no event.
- **It lists only tools marked read-only.** `list_boards` and `read_board` get
  `annotations: { readOnly: true }` in the board's `tools.ts`, which is true of them. The mark only
  chooses what's listed. What keeps the public from writing is its reach: it's a viewer.
- **What the public reads is what the space's manager allows.** Ana makes the public a viewer of
  Roadmap with `member.set`. A person can't seat another person, but a manager may let the public
  read.

The space's id is fixed, `roadmap`, because the server names it. The web's New space makes a random
id, so Ana makes Roadmap over REST, with `space.create { id: "roadmap" }`, as the run below does.

### Two scripts

`scripts/move.ts` moves a card over REST with a key. Its heart:

```ts
const response = await fetch(`${url}/api/actions/card.move`, {
  method: "POST",
  headers: {
    authorization: `Bearer ${process.env.COMPASS_KEY}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({ card, column }),
});
const answer = await response.json();
// A refusal is a 4xx with the Action's words: "“Roadmap” has no column “later”."
if (!response.ok) {
  console.error(`${response.status}: ${answer.error.message}`);
  process.exit(1);
}
console.log(`Moved ${answer.card} to ${answer.column}.`);
```

It takes a card's id and a column from its arguments, and the address from `COMPASS_URL`
(`http://127.0.0.1:8080` without it). It's a plain `fetch` on purpose: any language can make that
request. It calls the same `card.move` as the page and North. A refusal is a 4xx with the Action's
own words, printed, and the script exits with 1.

`scripts/watch.ts` watches the cards with Pairz's client:

```ts
const url = process.env.COMPASS_URL ?? "http://127.0.0.1:8080";
const app = await connect(url, { key: process.env.COMPASS_KEY });

app.db
  .collection<Card & { _id: string }>("card")
  .watch({}, { sort: { column: 1, order: 1 } }, (cards) => {
    const lines = cards.map((card) => `${card.column.padEnd(6)} [${card._id}] ${card.title}`);
    console.log(`${new Date().toISOString().slice(11, 19)}\n${lines.join("\n") || "(no cards)"}\n`);
  });
```

`connect` opens the socket as the key's person. `watch` prints the cards the key reaches now, and
again after every commit that changes them, whoever made it: the page, North, another script.

### The test

`tests/kit.ts` gets `settings` (to pass `links`) and one more helper, an assistant over MCP:

```ts
/**
 * An assistant outside, over MCP, as Claude Code posts it (protocol 2025-06-18): one JSON-RPC
 * message to the server `/mcp/<server>`, answered without a port.
 */
async function mcp(server: string, method: string, params?: Record<string, unknown>) {
  const request = new Request(`http://localhost/mcp/${server}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return await (await runtime.fetch(request)).json();
}
```

`tests/06-every-way.test.ts` is one scenario on one card. Ana makes Roadmap and lets the public read
it. Her Board tab makes the board. North, asked in Roadmap's chat, adds the card. The tab's Move
menu starts it. Then a key finishes it, over REST:

```ts
// A script with Ana's key finishes it, over REST: the same Action.
const { key } = await runtime.call<{ key: string }>(
  "api_key.create",
  { in: "roadmap", name: "Scripts", scope: { call: ["card.move"], read: ["card"] } },
  { actor: here },
);
const moved = await runtime.fetch(
  new Request("http://localhost/api/actions/card.move", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ card, column: "done" }),
  }),
);
assert.equal(moved.status, 200);
```

An assistant over MCP reads the card where the key left it, and can't write:

```ts
// An assistant over the public MCP server reads the same card, where the key left it…
const written = (await store.events(0)).length;
const listed = await mcp("roadmap", "tools/list");
assert.deepEqual(listed.result.tools.map((t: { name: string }) => t.name).sort(), [
  "list_boards",
  "read_board",
]);
const read = await mcp("roadmap", "tools/call", { name: "read_board", arguments: {} });
assert.match(read.result.content[0].text, /## Done \[done\]\n- \[.+\] Publish the roadmap/);
// …and can't write: a tool that writes isn't there for it, and its reads leave no record.
const write = await mcp("roadmap", "tools/call", {
  name: "create_card",
  arguments: { title: "Free stuff" },
});
assert.equal(write.error.message, "Unknown tool: create_card");
assert.equal((await store.events(0)).length, written);
```

Last, the test reads the card's life from the record, each step by whoever took it:

```ts
assert.deepEqual(
  life.map((e) => `${e.type} by ${who(e.actor)}`),
  [
    "card.created by north for ana",
    "action.started by ana",
    "card.updated by ana",
    "action.started by ana's key",
    "card.updated by ana's key",
  ],
);
```

### Three actors, four ways in

The record names three actors: **North for Ana**, who added the card; **Ana**, who started it from
the page; and **Ana's key**, which finished it from a script. The two moves are the same
`card.move`, with the same checks and the same words.

The assistant over MCP is the fourth way in, and it isn't on the record. A public server keeps
nothing, by design: its calls run as the public, which reads what it's allowed to and writes
nothing. So it reads the card, where the key left it, and the record doesn't change. A team member's
own assistant, acting as them over MCP and on the record as them, isn't covered by this chapter.

### What Pairz guarantees

- **One Action, every way in.** The page's Move menu, North's `move_card` and the key's REST call
  all run `card.move`. `“Roadmap” has no column “later”.` reaches the script as it reaches the page
  and the model.
- **One record, naming each.** `card.created` by North for Ana; `card.move` by Ana, then by Ana's
  key (its actor has `key` set). No line of Compass's code says who.
- **A key acts as its person, in its space, within its scope.** This key calls `card.move` and reads
  cards, and nothing else: asked to write a board, it's refused,
  `person ana may not write "board": not in its scope.`
- **The public reads, and can't write.** The public server lists only read-only tools; a write tool
  is `Unknown tool: create_card`. REST with no session and no key is `unauthorized`. The public's
  reads leave no record.
- **Live everywhere.** The client's `watch` answers after each commit, as the page's View does.

## Review it

1. **Settings are passed in, and secrets come from the environment** (AGENTS.md: "Settings are
   resources, not code"; "Keys stay in code: never in Action inputs"). `links.secret` and the key
   come from `process.env`, never from source.
2. **A public tool goes no further than the public reaches** (AGENTS.md: "A tool that goes past its
   caller, offered to a contact or the public, is a declassifier"). `read_board` reads as its
   caller, so the public sees only the space it views. No `ctx.as()`, no grant.
3. **Every tool a server offers has its `tool:<name>` View** (AGENTS.md: "An MCP server that offers
   a tool without its View doesn't start"). The board's, from chapter 5.
4. **Scripts use the same Actions, and fail loudly** (AGENTS.md, "Common mistakes": "A refusal
   returned as a value… A second Action, or a second input shape, for scripts"). `move.ts` calls
   `card.move`, and a refusal is a non-2xx it exits on.
5. **No code says who acted** (AGENTS.md: "The record and bytes"). The test reads it from
   `store.events`.
6. **Names match the reference and the `.d.ts`, not memory:**
   `api_key.create { in, name, scope: { call, read } }`, `mcp.<name>.{ in, public, tools }`,
   `connect(url, { key })`, `watch(filter, options, onChange)`.

## Check it works

```sh
npm run check
```

The new test, and the totals:

```text
✔ a page, North, a script's key and an assistant: one card, one rule, one record (121.744417ms)
ℹ tests 15
ℹ pass 15
ℹ fail 0
```

Every tag of Part 1 passes on a fresh checkout (`npm install && npm run check`):

```text
chapter-0: README only
chapter-1: ℹ pass 3 ℹ fail 0
chapter-2: ℹ pass 6 ℹ fail 0
chapter-3: ℹ pass 8 ℹ fail 0
chapter-4: ℹ pass 10 ℹ fail 0
chapter-5: ℹ pass 12 ℹ fail 0
chapter-6: ℹ pass 13 ℹ fail 0
```

Then a run, offline (`PORT=8906 npm start`, Ana signed in by name, ids shortened). First the setup,
over REST with Ana's session: Roadmap, the public as its viewer, a board, a card, and a key that may
call `card.move` and read cards:

```text
$ POST /api/actions/space.create  {"id":"roadmap","name":"Roadmap"}
{"space":"roadmap"}
$ POST /api/actions/member.set  {"space":"roadmap","member":{"kind":"public","id":""},"role":"viewer"}
null
$ POST /api/collections/board  {"in":"roadmap","name":"Roadmap","columns":[…]}
$ POST /api/collections/card  {"in":"roadmap","board":"<id>","column":"todo","order":1024,"title":"Publish the roadmap"}
{"acknowledged":true,"insertedId":"<id>"}
$ POST /api/actions/api_key.create  {"in":"roadmap","name":"Scripts","scope":{"call":["card.move"],"read":["card"]}}
{"key":"pairz_…","id":"…","hint":"pairz_…","role":"editor"}
```

Then the scripts, with `COMPASS_KEY` set and `scripts/watch.ts` running in another terminal:

```text
$ node scripts/move.ts <card> doing
Moved be989b24-… to doing.
$ node scripts/move.ts <card> later
400: “Roadmap” has no column “later”.
(exit 1)
$ node scripts/move.ts <card> done
Moved be989b24-… to done.
--- scripts/watch.ts printed:
01:51:00
todo   [be989b24-…] Publish the roadmap

01:51:02
doing  [be989b24-…] Publish the roadmap

01:51:03
done   [be989b24-…] Publish the roadmap
```

And an assistant over MCP, played with `curl` as a client posts it (headers
`mcp-protocol-version: 2025-06-18` and `accept: application/json, text/event-stream`):

```text
$ curl -X POST /mcp/roadmap  tools/list
list_boards  (readOnlyHint: true)
read_board  (readOnlyHint: true)
$ curl -X POST /mcp/roadmap  tools/call read_board {}
Board “Roadmap” [f4fcf93b-…]

## To do [todo]
(empty)

## Doing [doing]
(empty)

## Done [done]
- [be989b24-…] Publish the roadmap
$ curl -X POST /mcp/roadmap  tools/call create_card {"title":"Free stuff"}
{"jsonrpc":"2.0","id":3,"error":{"code":-32602,"message":"Unknown tool: create_card"}}
$ curl -X POST /api/collections/card  (no one signed in)
{"error":{"code":"unauthorized","message":"Sign in, or call with a key: `Authorization: Bearer <key>`."}}
```

An MCP client on your machine takes `http://127.0.0.1:8080/mcp/roadmap` as it is.
[Getting Started's chapter 5](../../getting-started/05-chatgpt-claude-and-gemini-over-mcp.md) shows
how to add a server to the common assistants. ChatGPT's and Claude's apps need a public `https`
address, which chapter 19 gives Compass.

## What this unlocks

That's what Part 1 set out to show. One card went through every way in: North added it, Ana started
it on the web, a script with her key finished it, and an assistant outside read it. The same rule
held for each of them, both moves were the same `card.move`, and the record names everyone who
changed the card. Nothing in Compass's code says who did what, and no way in has rules of its own.

- **Scripts for anyone with a key.** A key does only what its scope lists, in its space, as its
  person.
- **A board anyone can read.** The roadmap is public, and can't be written through.
- **A board that tells everyone.** The page and a script's `watch` follow each commit, whoever made
  it.

## Your challenge

Write `scripts/rename.ts`: it changes a card's title with a plain save,
`PATCH /api/collections/card/<id>`, with Ana's key. Run it with the key as it is, and read the
refusal: what's missing from the key's scope? Make a key that may also `write` cards, and run it
again. Then try the same request with a `column`: what does chapter 3's rule answer, and why does
the key's `write` on cards not change that?

Next, Part 2: North gets a charter, today's date, and a team.
