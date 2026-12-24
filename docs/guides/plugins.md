---
title: "Plugins"
description: "A plugin's folder: plugin.json, its skills and its agents; the names its parts call each other by; checking one against an app; what installing it in a space or for the whole org makes, who may, and what happens when it stops; what a new org starts with; and prices for the work it does."
section: Guides
order: 13
---

# Plugins

A plugin is things that go together, installed in a space in one step: a skill, the agents that
follow it, the board they work on, the routines that start them. It's a folder of text. Making one
takes no code, and an app writes none for any one of them.

This guide builds a plugin that reads customers' reviews and keeps a board of what to fix. It's
whole in [examples/plugins](https://github.com/pairzhq/pairz/tree/main/examples/plugins), with the
app that offers it and its tests.

## Its folder

```
reviews/
  plugin.json                  what it installs
  skills/triage/SKILL.md       a skill, as Agent Skills are written
  skills/triage/reply.md       a file of that skill
  agents/reader.md             an agent: a front matter, then its instructions
  agents/checker.md
```

`plugin.json` names each part. What isn't in it isn't installed.

```json
{
  "format": 1,
  "name": "reviews",
  "version": "1.0.0",
  "title": "Reviews",
  "description": "Reads what customers write, checks it, and keeps a board of what to fix.",
  "where": ["space"],
  "skills": ["triage"],
  "agents": ["reader", "checker"],
  "boards": [
    { "key": "jobs", "name": "Reviews", "columns": ["To do", "Reading", "In review", "Done"] }
  ],
  "routines": [
    {
      "name": "Weekly summary",
      "schedule": { "kind": "weekly", "days": [1], "time": "09:00", "timezone": "UTC" },
      "agent": "reader",
      "text": "Say what customers wrote about most last week, from the board {{board.jobs}}."
    }
  ],
  "answers": "reader",
  "start": "Paste a review and ask {{agent.reader}} to add it to the board."
}
```

| Field                          | What it says                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `format`                       | `1`, this one                                                                                                |
| `name`                         | what it's called by, everywhere and for good: lowercase words joined by dashes                               |
| `version`                      | `1.0.0`                                                                                                      |
| `title`, `description`, `icon` | what people read; the icon is an emoji                                                                       |
| `maker`                        | who makes it                                                                                                 |
| `where`                        | where it may be installed: `"space"`, `"org"` ([the whole org](#for-the-whole-org))                          |
| `skills`, `agents`             | each a folder in `skills/`, a file in `agents/`                                                              |
| `uses`                         | agents the app has already, by name: they join the space                                                     |
| `integrations`                 | MCP servers: `name`, `url` (https), `tools`, and `mode`, who signs in (`each`, the default, `space`, `none`) |
| `boards`                       | `key`, `name`, `description`, `columns`, and `fields` where boards have them                                 |
| `routines`                     | what `routine.create` takes, and `key`                                                                       |
| `answers`                      | the agent to talk to first: one of its own, or of `uses`                                                     |
| `start`                        | what to do first, for whoever installed it                                                                   |
| `prices`                       | what its work takes from the credits: see [prices](#prices)                                                  |

A key, a password or a token never goes in a plugin. An integration arrives with nobody signed in:
each person signs in to it, or a manager of the space does for everyone.

### An agent

```md
---
name: Reader
description: Reads a review and says what it asks for
tools: create_card, read_board, move_card, read_skill
---

You read what customers write. Follow the skill {{skill.triage}}, and add a card to the board
{{board.jobs}} for each thing to fix.
```

Its front matter has `name`, `description`, `tools`, `icon`, `model`, `effort` and `like` (the app's
agent whose model it takes). `tools` are tools the app has, by name, and what follows the front
matter is its instructions.

### A board's fields

Where boards have fields of their own, a plugin says a board's as `board.create` takes them:

```json
{
  "key": "jobs",
  "name": "Reviews",
  "columns": ["To do", "Done"],
  "fields": [
    { "name": "Page", "type": "link", "required": true },
    { "name": "Pages read", "type": "number" },
    { "name": "Size", "type": "choice", "options": ["Small", "Large"] }
  ]
}
```

A field is `text`, a `number`, a `date`, a `choice` of its `options`, a `checkbox` or a `link`.

### A routine

A routine does one thing: `text` to an `agent`, a `tool` to call (`{ "name", "input" }`), or another
`routine` of the plugin's, by its `key`. Without a `key`, it's the name made one: `Weekly summary`
is `weekly-summary`. The rest is as [routines](../reference/features/routines.md) have it in the
app: when it runs (`schedule`), where it posts (`post`, `chatName`, and `chatKey`, which is their
`key`).

Where the app's routines start on events, a column can do something:

```json
{
  "name": "Read it",
  "schedule": {
    "kind": "event",
    "on": "card.updated",
    "where": { "doc.board": "{{board.jobs}}", "doc.column": "reading" }
  },
  "agent": "reader",
  "text": "Read this review and fill in its card.",
  "post": "card"
}
```

## Names for its parts

The parts don't have their ids until they're made, so they call each other by the names the plugin
gives them, in double braces:

| In a text or a filter | What it becomes                                                            |
| --------------------- | -------------------------------------------------------------------------- |
| `{{board.jobs}}`      | the board's id                                                             |
| `{{agent.checker}}`   | what the agent is called by: `checker`, or `checker-2` where one was there |
| `{{skill.triage}}`    | the skill's name there                                                     |
| `{{routine.weekly}}`  | the routine's id                                                           |
| `{{agents}}`          | all of its own agents: a list in a filter, one after another in a text     |

In `plugin.json`, every pair of braces is one of these. In a skill or an agent, any other is the
file's own, a template's blank.

A name somebody has already isn't taken from them: a second `Checker` is `checker-2`, and every text
of the plugin's says so.

A filter names a column or a field by its id, which its name makes: `In review` is `in-review`,
`Pages read` is `pages-read`.

## An app offers it

```ts
import { plugins } from "@pairz/plugins";
import { readPlugin } from "@pairz/plugins/folder";

const reviews = await readPlugin(new URL("./plugins/reviews/", import.meta.url));

defineFeature({ name: "app", resources: { plugins: { reviews } } });
```

`readPlugin` reads a folder on the machine. For files kept anywhere else (a bucket, a repository),
`pluginOf(files)` takes them as text, by path. Both give the same plain data.

What a plugin may bring follows what the app has: agents with `@pairz/team`, boards with
`@pairz/work`, and skills, routines and integrations with Pairz's `skills`, `routines` and
`mcpClient`. A plugin with a part the app can't make isn't installed, and says which.

## Check it

`check` says everything that's wrong, all together, each with where it is. Run it in a test, against
the app that will offer the plugin:

```ts
import { appOf, check } from "@pairz/plugins";

test("the plugins we offer can be installed", async () => {
  const runtime = await createRuntime({ store: memoryStore(), features });
  assertEquals(check(reviews, appOf(runtime.describe())), []);
  await runtime.close();
});
```

```
agents/reader.md: this app has no tool "fly"
plugin.json: boards[0].columns: two are called "Done"
plugin.json: routines[0].text: nothing in the plugin is called {{board.job}}
```

It looks for:

- fields the format doesn't have, files that are missing, and files `plugin.json` doesn't name;
- tools, agents and events the app doesn't have;
- parts the app would refuse: each is held to the input of the Action that makes it;
- names in braces nobody answers to, and columns and fields the plugin's boards don't have;
- a card's routine that says no board, and routines that end up running themselves;
- [prices](#prices) that can't work.

An install runs the same check first, and makes nothing when it finds something.

## Installing it

On the web, `pluginsWeb` adds Plugins to a space's Toolbox: the list, a page for each with what it
adds, reaches and charges, and an Install button for those who manage the space. In code, it's an
Action:

```ts
const { state, parts, start, answers } = await runtime.call("plugin.install", {
  plugin: "reviews",
  space,
}, { actor: ana });
// parts: { boards: { jobs: "b5f…" }, agents: { reader: "reader", checker: "checker-2" }, … }
```

- **As the person installing.** Each part is made with the Action they'd call by hand, so a plugin
  never does more than they could, and what an app refuses them it refuses the plugin.
- **Routines arrive paused,** unless they turn them on as they install it (`running: true`). They
  run as that person.
- **One that stops goes on.** An install can stop anywhere: a server restarts, an Action refuses.
  The record keeps what was made, so running it again goes on from there and makes nothing twice.
- **What was there is used as it is.** An integration the space has already, or an agent that works
  there already, isn't added again.
- **Installed twice, it stays as it is.**

The record is a document of `pluginInstall`, read by whoever reads the space. It has the version, a
hash of the plugin's files, who installed it, and the id of each part.

After that, the parts are the space's: its people change them as any other board or agent.

**A new space may start with one.** Once it's named, its page asks "Start with a plugin", when the
app offers any that space could have. The one picked is installed there, and its `answers` agent
answers the space's new chats (`answers: true` in `plugin.install`); "Start without one" is one
press.

## For the whole org

A plugin with `"org"` in `where` is installed for every space at once, by the org's owners and
admins:

```ts
await runtime.call("plugin.install", { plugin: "crew", space: "*" }, { actor: owner });
```

The app's agents it `uses` join every space in use and each new one, and its `answers` agent answers
their new chats where nobody was chosen to. Its record is `crew@org`. That's all such a plugin may
bring for now: one with skills, agents or boards of its own goes in a space.

The record says which agents are on the org's team (`team`). When the org's owners take one off
(`agent.delete`), that's kept there, and `agent.restore` puts it back.

## What a new org starts with

An app names the plugin new orgs start with:

```ts
resources: {
  plugins: { crew, reviews },
  pluginDefaults: { org: "crew" },
}
```

As the org's runtime first opens, that plugin is installed by itself. Nobody waits for it: the first
page shows, and its agents arrive.

- **A partner's comes first.** In an org made from
  [a partner's link](many-orgs.md#partners-and-their-links), it's the partner's plugin instead, when
  the app offers it and that version is approved for the partner. Otherwise it's the app's.
- **For the whole org when it can be.** One that only a space takes goes in the first space someone
  makes, usually their Personal one, as that person. Other spaces then start with no agents until
  someone adds some, so prefer a plugin with `"org"` in `where`.
- **Chosen once.** One cut short goes on with the same plugin, after a moment or as the org opens
  again.
- **An org from before gets none by itself,** nor does someone joining an org.
- **It can't be installed?** The runtime says why on the console, and the next choice is tried.

The welcome each person sees the first time has a step on it: what it does, who came with it, its
`start`, and the other plugins they could add. The words are general; an app gives the step its own
title in its front end:

```ts
resources: {
  welcome: {
    plugins: {
      title: "Meet your team";
    }
  }
}
```

### An app's own team as a plugin

An app whose agents are fixed in code can make them its default plugin, so a new org can start with
something else, or without them. The agents stay where they are, with their ids, prompts and models:

1. Write a plugin with only a `plugin.json`: `"where": ["org", "space"]`, `"uses"` naming the
   agents, `"answers"` the one that answers new chats.
2. Say `default: false` on each of those agents, so nothing but the plugin brings them.
3. Offer the plugin and make it the default (`plugins`, `pluginDefaults`).
4. Name `plugin.adopt` in the app's `upgrades`:

```ts
defineFeature({
  name: "app",
  upgrades: ["plugin.adopt"],
  resources: { agents, plugins: { crew }, pluginDefaults: { org: "crew" } },
});
```

Each org from before then has the plugin as it is, once, before anything else runs: no space, chat
or agent changes, and the agents it took off its team are still off. New orgs start with the plugin
like any other.

An agent's prompt says who else is there by itself (the agents in the conversation, and those
`send_message` reaches). So don't name the others in its `instructions`: in an org that started with
another plugin, they aren't there.

## Prices

A plugin may say what its work takes from an org's credits, in an app that has the
[usage feature](usage-and-billing.md#charge-for-what-happens). In an app without it, a plugin with
prices isn't installed.

A price is a rule over events, in data:

```json
{
  "prices": [
    {
      "name": "done",
      "title": "A finished review",
      "on": ["card.created", "card.updated"],
      "where": {
        "doc.board": "{{board.jobs}}",
        "doc.column": "done",
        "$or": [{ "changed": { "$exists": false } }, { "changed": "column" }]
      },
      "once": "doc._id",
      "price": 5
    },
    {
      "name": "ai",
      "title": "Its agents' AI",
      "use": { "tags.agent": { "$in": "{{agents}}" }, "type": "llm" },
      "price": { "$multiply": ["$price", 0.5] }
    }
  ]
}
```

| Field           | What it says                                                                              |
| --------------- | ----------------------------------------------------------------------------------------- |
| `name`, `title` | what the rule is called by, and what people read of it                                    |
| `on`, `where`   | which events it adds a price to: their type, or several, and a filter over their data     |
| `use`           | or which usage it prices: a filter over each entry an event has                           |
| `once`          | charge one time for each value of this field of the event's data, however often it's seen |
| `type`          | the type of the entry it adds: `plugin`, unless said                                      |
| `cost`, `price` | what it costs the business, and what it takes from the credits                            |
| `max`           | the most one price may be                                                                 |

`cost` and `price` are formulas: a number, a field, or `$add` or `$multiply` of a list of those. A
rule reads `$doc.…`, the document the event is about (`$doc.fields.pages`). One with `use` reads
`$cost` and `$price`, as they were before the rule, and what the entry holds (`$use.quantities.…`),
and then has a `max`.

A rule is tied to the plugin: to one of its boards (`doc.board`), or to its own agents
(`tags.agent`). Nobody installs a plugin that prices the rest of their work.

**Who may charge.** The plugins an app offers in its own `plugins` resource may set prices. One
brought from anywhere else may only when the platform has approved that exact version, by the hash
of its files. With
[`@pairz/directory`](https://github.com/pairzhq/pairz/tree/main/packages/directory), staff do that
in the console (`pluginApproved`). When nobody can say, it isn't installed.

**On its board.** A column or a field that a price reads isn't taken off without asking: whoever
does it is told which plugin's prices use it. Renaming one changes nothing, since a price holds its
id.

People see each price before they install, by its `title`. A `cost` is the business's own, and is
never shown; a price that follows it says only that it does.
