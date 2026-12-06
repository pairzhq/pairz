---
title: "Chapter 1: Start Compass"
description: "Start Compass from Pairz's template, with North, its first agent, in a plugin of Compass's own. One list of plugins runs on the web, in the terminal and in the tests, and the record says North answered Ana, for her."
section: Build Compass
order: 10
status: stable
---

# Chapter 1: Start Compass

> Part 1 · Code: `chapter-1` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [the compiler](../../guides/the-compiler.md),
> [who, for whom, where](../../reference.md#who-for-whom-where),
> [chat](../../reference/plugins/chat.md), [models](../../reference/plugins/models.md),
> [dev sign-in](../../reference/plugins/dev-sign-in.md)

## The pain

A coding agent will start a project any way you let it. It picks a layout, names things, and wires a
model into a route. Each of those choices is one more thing you review, and one more thing the next
session can undo.

And the AI usually arrives last. It gets a chat endpoint, a prompt and its own way into the
database. From then on there are two apps: the one people use, with its checks, and the one the
agent uses, with whatever checks someone remembered to copy.

## The problem

You want the first commit to settle what every later change depends on:

- where each kind of code goes, so you know where to look in a diff;
- the agent as part of the app from the start: a caller like any person, under the same rules, on
  the same record;
- one app that runs on the web, in the terminal and in a test, from one list of plugins, with no API
  key.

## The request

Give your coding agent this:

```text
Run `npx pairz@next init compass`, then read compass/node_modules/pairz/AGENTS.md, the-compiler.md
("Start an app", "The files and their names"), reference.md ("Who, for whom, where") and the
plugin pages chat, models, spaces, dev-sign-in, chat-web, spaces-web and terminal-shell.
In package.json: name "compass", "pairz": "^1.0.0-rc.87", "prepare": "pairz gen"; git-ignore
package-lock.json. Remove the orders example. Add a `compass` plugin whose resources/agents.ts
declares North (model alias `north`, answers new chats). app.ts: models, chat, ...access,
devSignIn, compass, then a settings plugin that sets the aliases north, east, south, west and
cheap (`fake/echo` without a key). Serve it on the web (webShell, chatWeb, spacesWeb) and in the
terminal, and give the project its own AGENTS.md. Test: Ana's message gets North's reply, on the
record.
```

<!-- rc.88: `pairz init <name>` names the app and writes the range itself, and may add `prepare`; drop the package.json sentence from the request then. -->

The reference pages ship inside the package, at the version you installed, and
`node_modules/pairz/llms.txt` lists them. Your agent reads the Pairz you run, not the one it
remembers. The first `npx` downloads Pairz and its tools, which can take a few minutes.

## The solution

What should come back, file by file. The course's `chapter-1` tag has all of it:
`git diff chapter-0 chapter-1`.

### package.json

<!-- rc.88: `init` writes the name and the range itself; this paragraph shrinks to the `prepare` and `terminal` scripts, or to `terminal` alone if the template adds `prepare`. -->

`init` writes `"name": "orders-app"` and pins the exact version it ran (`"pairz": "1.0.0-rc.87"`).
Compass is named `compass` and asks for `^1.0.0-rc.87`, with `package-lock.json` git-ignored, so
`npm install` gets the newest 1.x. `prepare` runs `pairz gen` on `npm install`. The compiler's
output, `.pairz/build/`, is git-ignored, so a fresh clone has none. Without `prepare`,
`npm run check` on a fresh clone fails at once:

```text
.pairz/build/plugins/compass/mod.ts is stale or missing. Run pairz gen.
```

The scripts:

```json
"scripts": {
  "prepare": "pairz gen",
  "dev": "pairz gen && node dev.ts",
  "start": "pairz gen && node --env-file-if-exists=.env --import ./tsx.ts server.ts",
  "terminal": "pairz gen && node --env-file-if-exists=.env --import ./tsx.ts terminal.ts",
  "build": "pairz gen && tsc --noEmit",
  "test": "node --import ./tsx.ts --test \"tests/*.test.ts\"",
  "check": "pairz gen --check && tsc --noEmit && eslint . && prettier --check . && npm test"
},
```

`terminal` is new, and `start` reads `.env` if there is one. The template's `dev.ts` gets the same
`--env-file-if-exists=.env` on the server it starts. The rest of the template's tooling stays as
`init` wrote it.

### North

`plugins/compass/plugin.ts` holds the plugin's own fields. Compass builds on chat, and says so: the
runtime won't start it without chat.

```ts
import type { Plugin } from "pairz";

/** Compass, the product: its agents, on Pairz's chat. */
export default { requires: ["chat"] } satisfies Partial<Plugin>;
```

`plugins/compass/resources/agents.ts` adds North to chat's `agents` resource:

```ts
import type { Agent } from "pairz/plugins/agents";

/**
 * The team, as chat's `agents` resource. North answers every new chat (`default`), and thinks
 * with the model the app sets for the `north` alias (app.ts), so the plugin never names one.
 */
export default {
  north: {
    name: "North",
    icon: "🧭",
    description: "Ask North to set the goal, make a decision, or say what happens next.",
    model: "north",
    default: true,
    instructions: `# North

You lead this team, and people come to you first. Your job: understand what they're trying to
achieve and carry the work to a clear decision: what we'll do, who does it, what happens next.
You decide what we do, never what is true; evidence decides that.

## How you work
1. If the goal isn't obvious, say it back in one line. Ask a question only when the answer would
   change what you do.
2. When the person has to choose, say which you'd pick and why.

## What you hand back
The decision or the answer first. Then, briefly: why, what we're not doing, and the next step
with its owner.`,
  },
} satisfies Record<string, Agent>;
```

- **The file's path is its name.** `resources/agents.ts` holds entries of the `agents` resource, and
  `pairz gen` assembles the plugin from its files. There's no hand-written `mod.ts`.
- **`model: "north"` is an alias.** The plugin never names a model; `app.ts` decides what `north`
  thinks with.
- **`default: true`:** North joins every new chat.
- **The instructions say only what's true today.** North's name, icon and description are production
  Compass's. Its instructions leave out teammates, tools and a charter, which come in chapters 5, 7
  and 8.

### app.ts

The list of plugins, in order, and the settings:

```ts
import { definePlugin, type Plugin } from "pairz";
import { models } from "pairz/plugins/models";
import { chat } from "pairz/plugins/agents";
import { access, devSignIn } from "pairz/plugins/access";
import compass from "#pairz/plugins/compass/mod.ts";

/** What the server, the terminal or a test passes in: app.ts reads no environment. */
export type Settings = {
  /** Model providers' API keys. Without one, every agent answers with Pairz's offline model. */
  keys?: { openai?: string };
};

/**
 * What each model alias thinks with: one per agent of the team, and `cheap` for summaries and
 * notes. On OpenAI with its key; without it, `fake/echo`, Pairz's offline model, which echoes what
 * it's told and calls a tool when the message names it.
 */
function modelsOf(openai?: string) {
  const on = (model: string, effort: string) =>
    openai ? { model: `openai/${model}`, effort } : "fake/echo";
  return {
    north: on("gpt-6.1-terra", "low"),
    east: on("gpt-6.1-terra", "high"),
    south: on("gpt-6.1-terra", "high"),
    west: on("gpt-6.1-terra", "xhigh"),
    cheap: on("gpt-6-luna", "low"),
  };
}

/** Compass's settings, last: a later plugin's resources patch an earlier one's. */
function settingsPlugin(settings: Settings): Plugin {
  const openai = settings.keys?.openai;
  return definePlugin({
    name: "compass-settings",
    resources: {
      provider: openai ? { openai: { apiKey: openai } } : {},
      model: modelsOf(openai),
    },
  });
}

/** Every plugin Compass runs, in order: the server, the terminal and the tests run this list. */
export function plugins(settings: Settings = {}): Plugin[] {
  return [models, chat, ...access, devSignIn, compass, settingsPlugin(settings)];
}
```

- **It reads no environment.** The server, the terminal and the tests pass `settings` in. So a test
  runs this same list with no key, and a key never sits in the plugins' code.
- **The order matters.** A later plugin's resources patch an earlier one's, so the settings plugin
  comes last, and its `model` and `provider` win.
- **`...access`** is spaces, identity and contacts: who people are, and the spaces they work in.
  **`devSignIn`** lets you sign in by name on this machine; Pairz won't start it on a public
  address.
- **All five aliases are set now**, though only North exists. Later chapters add agents without
  touching the settings. Without a key each alias is `fake/echo`, which says back what it's sent.

### The web and the terminal

`server.ts` runs the app's plugins and the page, on this machine:

```ts
const runtime = await createRuntime({
  store: memoryStore(),
  plugins: [...plugins({ keys: { openai: process.env.OPENAI_API_KEY } }), webPage, page],
});
const server = await listen(runtime.fetch, {
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 8080),
});
console.log(`Compass on ${server.url}`);
```

It listens on `127.0.0.1` because dev sign-in is for this machine. It reads the key from the
environment and passes it in. On `SIGTERM` it stops listening and gives running turns up to eight
seconds to finish, as [serving on the web](../../guides/serving-on-the-web.md) shows. Everything is
in memory, and gone when it stops.

`front.ts` lists what the browser runs, and where the person starts:

```ts
import type { Plugin } from "pairz";
import type { Client } from "pairz/web";
import { webShell } from "pairz/plugins/interfaces/web";
import { chatWeb } from "pairz/plugins/agents/web";
import { spacesWeb } from "pairz/plugins/access/web";

/** Compass's front ends, for the browser: Pairz's web shell, its chats and its spaces. */
export const front: Plugin[] = [webShell, chatWeb, spacesWeb];

/** Where the person works first: their Personal space. */
export const start = async (client: Client) => ({
  space: (await client.call<{ space: string }>("space.personal", {})).space,
});
```

`browser.tsx` hands both to `web()`. The page writes no CSS: Pairz's shell, chats and spaces draw
it.

`terminal.ts` runs the same plugins, plus the terminal's own. Front ends load only in the process
that draws them. Then it decides who you are:

```ts
const me = process.env.COMPASS_ME || userInfo().username;
```

```ts
await runtime.call("person.set", { person: me, name: me });
// You type as yourself: every call and read is yours, under the rules.
const actor: Actor = { kind: "person", id: me };
const { space } = await runtime.call<{ space: string }>("space.personal", {}, { actor });
await terminal({ runtime, me, actor, space, banner: "Compass" });
await runtime.close();
```

You are `COMPASS_ME`, or your user name on this machine, in your Personal space. Every call you make
there runs as you, under the same rules as the web's.

### The project's own guide

Pairz's AGENTS.md asks each project for a short guide of its own, so that the next agent session
knows what this app decided. `AGENTS.md` is that template, word for word, with the version as the
range, plus Compass's own conventions:

```text
Compass's own:

- `app.ts` exports `Settings` and `plugins(settings)`, ending with `compass` and then the settings
  plugin. Agents name a model alias (`north`, `east`, `south`, `west`, `cheap`); the settings set
  them, each `fake/echo` without a key.
- `server.ts` serves the web (`front.ts`: the browser's plugins), `terminal.ts` the terminal.
- `tests/kit.ts` starts the app with North on a script (`start`, `person`, `space`). Each change
  adds its own `tests/NN-slug.test.ts`; `tests/describe.test.ts` lists every plugin of the app's own.
```

`CLAUDE.md` is the one line `@AGENTS.md`, for agents that read that file instead.

### The tests

`tests/kit.ts` is AGENTS.md's kit: a scripted model that plays its moves in order and keeps what
each call sent it, and `start`, which runs the app as `app.ts` makes it, in memory, with the `north`
alias on the script. Compass adds two helpers, returned by `start`:

```ts
/** Someone with an account (`ana` is Ana), working in their Personal space: their `in`. */
async function person(id: string): Promise<Actor> {
  await runtime.call("person.set", { person: id, name: id[0].toUpperCase() + id.slice(1) });
  const actor: Actor = { kind: "person", id };
  const { space } = await runtime.call<{ space: string }>("space.personal", {}, { actor });
  return { ...actor, in: space };
}

/**
 * A shared space, made by `manager`, with `editors` in it: its id. The editors are seated by the
 * app's own code, as a test may: a person managing a space invites people by email instead.
 */
async function space(name: string, manager: Actor, editors: Actor[] = []): Promise<string> {
  const made = await runtime.call<{ space: string }>(
    "space.create",
    { name },
    { actor: manager },
  );
  for (const { kind, id } of editors) {
    await runtime.call("member.set", { space: made.space, member: { kind, id }, role: "editor" });
  }
  return made.space;
}
```

An actor is who acts, and `in` is where. `space()` seats editors with no actor, as the app's own
code: a person can't put another person in a space directly. People join by invitation, which
chapter 17 teaches.

`tests/01-north.test.ts` is the chapter's test:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Actor, personOf } from "pairz";
import { start } from "./kit.ts";

test("Ana writes in her Personal space; North answers, for her, on the record", async () => {
  const { runtime, store, north, person } = await start(["Hello, Ana. What are we deciding?"]);
  try {
    const ana = await person("ana");
    const bruno = await person("bruno");
    const before = (await store.events(0)).length;

    const { thread } = await runtime.call<{ thread: string }>(
      "chat.send",
      { in: ana.in, text: "Hi North." },
      { actor: ana },
    );
    await runtime.idle();

    // The record: Ana's call, with her message in it, then North's reply, a turn of its own.
    const events = (await store.events(0)).slice(before);
    const said = events.filter((e) => e.type.startsWith("action.") || e.type === "message.created");
    assert.deepEqual(
      said.map((e) => e.type),
      ["action.started", "message.created", "action.completed", "message.created"],
    );
    const [, asked, , reply] = said;
    assert.deepEqual(asked.actor, ana); // Ana herself, where she wrote
    assert.equal(reply.actor?.kind, "agent"); // the reply: by North…
    assert.equal(reply.actor?.id, "north");
    assert.equal(personOf(reply.actor), "ana"); // …working for Ana
    assert.equal(reply.actor?.in, ana.in); // …in her Personal space

    // What North was sent: its own instructions, and Ana's message, by name.
    assert.match(north.sent[0].instructions ?? "", /^# North/);
    assert.equal(north.sent[0].messages[0].text, "Ana: Hi North.");

    // What each reads: Ana, the conversation; Bruno, nothing of it.
    type Message = { from: string; text: string };
    const history = (actor: Actor) =>
      runtime.query<Message[]>("message.history", { thread }, { actor });
    assert.deepEqual(
      (await history(ana)).map((m) => `${m.from}: ${m.text}`),
      ["ana: Hi North.", "north: Hello, Ana. What are we deciding?"],
    );
    assert.deepEqual(await history(bruno), []);
  } finally {
    await runtime.close();
  }
});
```

Ana's `chat.send` is one job on the record: `action.started`, the new thread, her message, a
`turn.requested` event, then `action.completed`. North's reply is a second job, its turn, caused by
`turn.requested`, after Ana's call has completed. The test keeps the Action and message events and
checks that order.

`tests/describe.test.ts` and `tests/boundaries.test.ts` are AGENTS.md's, listing `compass`. The
first reads each of the app's own plugins as a tool would, and fails on a problem it finds, such as
a schema that names no fields. The second fails when a plugin imports another's code instead of its
`contract.ts`, or uses a plugin it doesn't require.

### What Pairz guarantees

- **Who, for whom, where, on every event.** North's reply is recorded as
  `{ kind: "agent", id: "north", for: ana, in: "personal:ana" }`. No line of Compass's code wrote
  that.
- **The rule is at the data.** The conversation lives in Ana's Personal space. Bruno's read of it
  comes back empty, though no handler checks who's asking: chat's collections live in spaces, and
  the runtime filters every read by what the reader reaches.
- **A wrong model fails at start.** A model alias that's wrong, or an effort its model doesn't take,
  stops `createRuntime`, not the first turn.
- **One list, every place.** The web, the terminal and the tests run the same `plugins()`.

## Review it

1. **`app.ts` reads no environment** (AGENTS.md: "Settings are resources, not code"). Keys come in
   as `settings`; only `server.ts` and `terminal.ts` read `process.env`. North names an alias, never
   a model.
2. **One declaration per file, each a default export** (AGENTS.md: "Start a project";
   the-compiler.md: "The files and their names"). `resources/agents.ts` exports the resource's
   entries, and `plugin.ts` only the plugin's own fields. No hand-written `mod.ts`.
3. **The settings plugin is last** (AGENTS.md: "How Pairz works, in one minute": a later plugin's
   resources patch an earlier one's). Anything listed after it could undo its aliases.
4. **The project's guide is AGENTS.md's template** (AGENTS.md: "Give the project its own guide"),
   short and true, and `CLAUDE.md` is the one line `@AGENTS.md`.
5. **No test needs a key** (AGENTS.md: "Test without an API key"). The kit puts `north` on a script,
   and the describe and boundaries tests list `compass`.
6. **Names match the reference and the `.d.ts`, not memory:** `person.set`, `space.personal`,
   `chat.send`, `message.history`, `personOf`, and the terminal's
   `terminal({ runtime, me, actor, space, banner })`. Check each against its plugin's page.

## Check it works

```sh
npm install
npm run check
```

`check` runs `pairz gen --check` (the generated files are current), `tsc`, ESLint, Prettier, then
the tests. Its last lines:

```text
✔ Ana writes in her Personal space; North answers, for her, on the record (111.036708ms)
✔ each plugin imports another only through its contract, and requires it (1.179167ms)
✔ compass describes itself without problems (0.916167ms)
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

In the terminal, with no key, as Ana:

```sh
COMPASS_ME=ana npm run terminal
```

```text
.env not found. Continuing without it.
Compass
ana → north › Hi North.
north › You said: ana: Hi North.
```

Without a key North is `fake/echo`: it says back what it was sent, so you see the message as North
gets it, with who said it. Node prints the first line when there's no `.env`. `/prompt` shows
everything North is sent, and `/quit` leaves.

On the web:

```sh
PORT=8901 npm run dev
```

```text
.env not found. Continuing without it.
.env not found. Continuing without it.
Compass on http://127.0.0.1:8901/
```

Without `PORT` it's 8080. Open the address, type a name, and say hi to North. The page is one more
caller: over HTTP, it signs in, finds its Personal space and calls the same `chat.send`.

```text
POST /signin/dev {"name":"Ana"}                 → {"person":"ana"}
POST /api/actions/space.personal {}             → {"space":"personal:ana"}
POST /api/actions/chat.send {in, "Hi North."}   → {"thread":"dff05033-…","message":"3ed20d98-…"}
GET  /api/queries/message.history?params={thread}
  ana: Hi North.
  north: You said: ana: Hi North.
```

## What this unlocks

- **A layout to review against.** Each later chapter adds files where this one put them: a folder
  per plugin, a file per declaration. `npm run check` fails when generated files are stale, when a
  plugin reaches into another's code, or when a declaration has a problem.
- **North is a caller, not a back door.** Its reply is on the record as North, for Ana, in her
  space. When North gets tools in chapter 5, they run under the same rules as Ana's clicks.
- **One list of plugins, every way in.** The web, the terminal and the tests run `plugins()`.
  Chapter 6 adds a script and an outside assistant to the same app.

## Your challenge

Bring in Bruno. Ask your agent for a test in which Ana and Bruno each say hi to North in their own
Personal space. Check that each reads only their own conversation with `message.history`, and that
each of North's calls (`north.sent`) held only its asker's message. Review the diff with this
chapter's checklist.

Next, the board: its data, and who sees it.
