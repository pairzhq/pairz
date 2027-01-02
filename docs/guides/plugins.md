---
title: "Plugins"
description: "A plugin's folder: plugin.json, its skills and its agents; the names its parts call each other by; checking one against an app; what installing, updating and removing it does, in a space or for the whole org, and who may; plugins from outside, brought from GitHub or the MCP registry and approved; what a new org starts with; and prices for the work it does."
section: Guides
order: 13
---

# Plugins

A plugin is things that go together, installed in a space in one step: a skill, the agents that
follow it, the workflow they work on, the routines that start them. It's a folder of text. Making
one takes no code, and an app writes none for any one of them.

This guide builds a plugin that reads customers' reviews and keeps a workflow of what to fix. It's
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
  "description": "Reads what customers write, checks it, and keeps a workflow of what to fix.",
  "where": ["space"],
  "skills": ["triage"],
  "agents": ["reader", "checker"],
  "workflows": [
    { "key": "jobs", "name": "Reviews", "columns": ["To do", "Reading", "In review", "Done"] }
  ],
  "routines": [
    {
      "name": "Weekly summary",
      "schedule": { "kind": "weekly", "days": [1], "time": "09:00", "timezone": "UTC" },
      "agent": "reader",
      "text": "Say what customers wrote about most last week, from the workflow {{workflow.jobs}}."
    }
  ],
  "answers": "reader",
  "start": "Paste a review and ask {{agent.reader}} to add it to the workflow."
}
```

| Field                          | What it says                                                                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `format`                       | `1`, this one                                                                                                                                                                  |
| `name`                         | what it's called by, everywhere and for good: lowercase words joined by dashes                                                                                                 |
| `version`                      | `1.0.0`                                                                                                                                                                        |
| `title`, `description`, `icon` | what people read; the icon is an emoji                                                                                                                                         |
| `maker`                        | who makes it                                                                                                                                                                   |
| `where`                        | where it may be installed: `"space"`, `"org"` ([the whole org](#for-the-whole-org))                                                                                            |
| `skills`, `agents`             | each a folder in `skills/`, a file in `agents/`                                                                                                                                |
| `uses`                         | agents the app has already, by name: they join the space                                                                                                                       |
| `integrations`                 | MCP servers: `name`, `url` (https), `tools`, `mode`, who signs in (`each`, the default, `space`, `none`), and `header`, where a key goes when it isn't `Authorization: Bearer` |
| `workflows`                    | `key`, `name`, `description`, `columns`, and `fields` where workflows have them                                                                                                |
| `routines`                     | what `routine.create` takes, and `key`                                                                                                                                         |
| `answers`                      | the agent to talk to first: one of its own, or of `uses`                                                                                                                       |
| `start`                        | what to do first, for whoever installed it                                                                                                                                     |
| `prices`                       | what its work takes from the credits: see [prices](#prices)                                                                                                                    |

A key, a password or a token never goes in a plugin. An integration arrives with nobody signed in:
each person signs in to it, or a manager of the space does for everyone. Work that an event starts
(a routine that runs when a card moves) uses only what's everyone's: `mode` `space` or `none`.

### An agent

```md
---
name: Reader
description: Reads a review and says what it asks for
tools: create_card, read_workflow, move_card, read_skill
---

You read what customers write. Follow the skill {{skill.triage}}, and add a card to the workflow
{{workflow.jobs}} for each thing to fix.
```

Its front matter has `name`, `description`, `tools`, `icon`, `model`, `effort` and `like` (the app's
agent whose model it takes). `tools` are tools the app has, by name, and what follows the front
matter is its instructions.

### A workflow's fields

Where workflows have fields of their own, a plugin says a workflow's as `workflow.create` takes
them:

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
app: when it runs (`schedule`), where it posts (`post`, `chatName`).

Where the app's routines start on events, a column can do something:

```json
{
  "name": "Read it",
  "schedule": {
    "kind": "event",
    "on": "card.updated",
    "where": { "doc.workflow": "{{workflow.jobs}}", "doc.column": "reading" }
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
| `{{workflow.jobs}}`   | the workflow's id                                                          |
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

What a plugin may bring follows what the app has: agents with `@pairz/team`, workflows with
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
plugin.json: workflows[0].columns: two are called "Done"
plugin.json: routines[0].text: nothing in the plugin is called {{workflow.job}}
```

It looks for:

- fields the format doesn't have, files that are missing, and files `plugin.json` doesn't name;
- tools, agents and events the app doesn't have;
- parts the app would refuse: each is held to the input of the Action that makes it;
- names in braces nobody answers to, and columns and fields the plugin's workflows don't have;
- a card's routine that says no workflow, and routines that end up running themselves;
- [prices](#prices) that can't work.

An install runs the same check first, and makes nothing when it finds something. A plugin made up to
rc.134, when workflows went by `board`, is told what to write now, wherever it says it.

## Installing it

On the web, `pluginsWeb` adds Plugins to a space's page: the list, a page for each with what it
adds, reaches and charges, and an Install button for those who manage the space. In code, it's an
Action:

```ts
const { state, parts, start, answers } = await runtime.call("plugin.install", {
  plugin: "reviews",
  space,
}, { actor: ana });
// parts: { workflows: { jobs: "b5f…" }, agents: { reader: "reader", checker: "checker-2" }, … }
```

- **As the person installing.** Each part is made with the Action they'd call by hand, so a plugin
  never does more than they could, and what an app refuses them it refuses the plugin.
- **Routines arrive paused,** unless they turn them on as they install it (`running: true`). Those
  of [what a new org starts with](#what-a-new-org-starts-with) are on, as nobody is there to say.
  They run as that person.
- **All of it, or nothing.** An install is one transaction: when a server restarts or an Action
  refuses halfway, nothing of it is there. So are an update and a removal, and two at once are one
  after the other. The whole org's is changed a space at a time, each in a transaction of its own,
  so chats go on meanwhile. One that stops halfway leaves every space whole, on one version or the
  other, and goes on when it's asked again.
- **An integration nobody signs in to** (`"mode": "none"`) is asked for its tools right after. One
  that doesn't answer, or asks for a sign-in after all, is installed and says so in Integrations.
- **What was there is used as it is.** An integration the space has already, or an agent that works
  there already, isn't added again.
- **Installed twice, it stays as it is.**

The record is a document of `pluginInstall`, read by whoever reads the space. It has the version, a
hash of the plugin's files, who installed it, and the id of each part.

After that, the parts are the space's: its people change them as any other workflow or agent.

## Another version

An app offers one version of a plugin, the one in its `plugins` resource. Where another is
installed, the plugin's page says so, and shows what the new one would do. Those who manage the
space bring it up to date:

```ts
await runtime.call("plugin.update", { plugin: "reviews", space }, { actor: ana });
```

- **What nobody changed is replaced.** The record keeps a hash of each part as the plugin wrote it,
  so one that reads otherwise now is one someone changed.
- **What someone changed stays,** and so does what they deleted. Once the update is done, the page
  shows each beside the plugin's own, with a button to use that one. In code, `take` names them:
  `{ plugin, space, take: ["skills/triage"] }`. `plugin.get` has them in `offers`.
- **New parts are added, and those it dropped go,** unless someone changed them: then they're the
  space's own from then on.
- **A workflow only gains.** New columns, fields and options are added where the plugin says,
  whoever changed the workflow. Nothing is taken off it, and one its people took off stays off.
- **More access, or a price, asks first.** A version that uses another tool, brings another of the
  app's agents, reaches another service, more of its tools or with one account for everyone, starts
  a routine on another event or at other times, or has a price that's new or higher, is refused with
  the code `needs_confirm` and a list of what it asks. Nothing changes until someone says yes to
  that version by its number: `{ plugin, space, confirm: "2.0.0" }`. A lower price asks nothing. One
  that drops the price of its agents' work does ask: the usual price is what's left.
- **Prices change for what happens from then on.** What was charged isn't changed, and a rule keeps
  its id as long as its `name` is the same, so what `once` charged for isn't charged again.
- **Routines it brings arrive paused.** Those already there stay on, or paused, as they were.

Like an install, all of an update is done, or nothing.

## Taking it away

```ts
const { kept } = await runtime.call("plugin.remove", { plugin: "reviews", space }, { actor: ana });
```

- **What it added goes:** its prices first, so nothing is charged meanwhile, then its routines,
  agents, skills and integrations. An agent or an integration that was there before it stays, and so
  does one that another plugin of the space uses, until that one goes too.
- **What people did stays:** workflows with their cards, documents, and chats.
- **An agent or a skill someone changed stays too,** as the space's own, and `kept` names it. To
  take it away with the rest, name it in `discard`:
  `{ plugin, space, discard: ["agents/checker"] }`. The page asks for each one, and keeps them
  unless told not to.
- **It works for a plugin the app no longer offers.**

Installed there again, a plugin finds the workflow it left, with its cards, and adds what's missing.
One that was archived is brought back, and one that was deleted is made again. Its prices have the
ids they had, so cards that were charged for aren't charged again.

**A new space may start with one.** Once it's named, its page asks "Start with a plugin", when the
app offers any that space could have. The one picked is installed there, and its `answers` agent is
the space's default responder (`answers: true` in `plugin.install`); "Start without one" is one
press.

## For the whole org

A plugin with `"org"` in `where` is installed for every space at once, by the org's owners and
admins:

```ts
await runtime.call("plugin.install", { plugin: "reviews", space: "*" }, { actor: owner });
```

Its record is `reviews@org`. What the org can share is kept once, and each space has its own of the
rest:

| Kept once, for every space                                                             | Each space's own, once it turns the plugin on |
| -------------------------------------------------------------------------------------- | --------------------------------------------- |
| its skills, read by the agents of every space                                          | its workflows                                 |
| its agents, and the app's it `uses`, which work in every space in use and each new one | its routines                                  |
| its integrations, added to the org                                                     | its prices                                    |

Its `answers` agent is the default responder where nobody was chosen (nor no agent). Someone from
outside, in a chat shared with them, reads none of its skills.

A plugin with workflows, routines or prices waits in each space to be turned on, by those who manage
it, with the same Action. On its page the button says "Turn on here":

```ts
await runtime.call("plugin.install", { plugin: "reviews", space }, { actor: ana });
```

That record, `reviews@<space>`, hangs from the org's (`under`). Taking it away there turns the
plugin off in that space alone: its routines and prices go, its workflow and its cards stay, and its
agents still work there, at the usual price.

- **In a skill or an agent, a workflow is said by its name.** Each space has a workflow of its own,
  so `{{workflow.jobs}}` becomes `Reviews` there, and the agent finds the one where it's working.
  `{{routine.weekly}}` is its name too. In a routine and a price, they're the ids of that space's.
- **An integration's `mode` is `each` or `none`.** One account for a space (`space`) has no space to
  be in.
- **Another version comes to the whole org at once.** The org's owners and admins update it, and
  every space that turned it on is updated with it. What someone changed in a space stays, and is
  offered there. A space can't go ahead of the org.
- **Taken away, it leaves every space,** the prices of all of them first.
- **A space that's put away** isn't changed, except that its prices go with the rest. Once it's
  brought back, those who manage it update it, or take away what's left.
- **A Personal space is a space like any other:** the agents work there, and there's a workflow only
  once the plugin is turned on there, by its person, or an owner or admin of the org, who manage
  every space.
- **A plugin is the org's, or some spaces' own, never both.** Where a space has installed it by
  itself, the org's install is refused, and says which. Once the org has it, a space turns on the
  org's.

The record says which of the app's agents the plugin brings to the org's team (`team`). When the
org's owners take one off (`agent.delete`), the org's own document of that agent says so, as for any
agent of the app's. It stays off if the plugin is taken away and installed again, until
`agent.restore` or `agent.reset` puts it back.

In a front end, `pluginsWeb` adds Plugins to the org's page, where its owners and admins install.

## From outside

Many plugins, skills and MCP servers are published already, for other apps. An app lets its people
bring them with one resource:

```ts
resources: {
  pluginImports: {},
}
```

Those who manage a space then have "From outside" on its Plugins page. In code:

```ts
const { import: id } = await runtime.call("plugin.import", {
  address: "https://github.com/acme/tools/tree/main/plugins/review-kit",
  space,
}, { actor: ana });
```

`address` is one of these:

- **A folder of a public repository on GitHub:** its page there, at a branch, a tag or a commit
  (`https://github.com/acme/tools/tree/v1/plugins/kit`), or `owner/repository` for all of it. A
  plugin written for Claude Code (`.claude-plugin/plugin.json`) or Codex
  (`.codex-plugin/plugin.json`), or a folder with a `SKILL.md`. An address that holds several is
  answered with the list of them (`pick_one`). One with a `SKILL.md` at its top and no manifest is
  that skill, with all that's in it.
- **A server's name in the [MCP registry](https://registry.modelcontextprotocol.io):**
  `com.example/tickets`. Its entry is read from the registry as it's brought. Where the app keeps
  [the registry's list](#the-registrys-list-for-many-orgs), `plugin.search` finds one by words, and
  the page does as you type some without a slash. Anyone may list a server there, so a name says who
  made it and not that it's good.

### What it becomes

It's turned into a plugin like any other, with nothing run and no AI. What has no place here is left
out, and said:

| In the folder                                                                | Here                                                                                |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `skills/<name>/`, `.agents/skills/<name>/`                                   | the same skill, with its text files. Its scripts can be read, and nothing runs them |
| `commands/*.md`                                                              | a skill                                                                             |
| `agents/*.md`                                                                | an agent, without its tools and model, which are another app's                      |
| an MCP server with an https address                                          | an integration, with the name of the header its key goes in and never a key         |
| an MCP server that runs as a command                                         | left out                                                                            |
| hooks, a skill's or an agent's own too                                       | left out. If one could stop something, it's said that the protection is gone        |
| `bin/`, themes, monitors, language servers, `.app.json`                      | left out                                                                            |
| pictures, links to other files, files over 500 kB, a skill of over 200 files | left out                                                                            |
| `prices`, `workflows`, `routines`, `uses`                                    | left out: one from outside has none                                                 |

Its name gets the hash of where it's from (`review-kit-3f9a1c2b`), so two sources can't pass for
each other, nor for a plugin of the app's. Its version gets the commit.

### A yes to one exact copy

What was brought waits, and nothing of it is offered or used. The org's owners and admins find it on
the org's Plugins page. Where nobody runs the org, those who manage the space decide.
`plugin.imported` shows it whole: every text its agents will read, the commit, the license, the
addresses it reaches, what was left out. A character nobody would see, such as one that turns the
text around, is written where it is: `⟦U+202E⟧`.

```ts
const { waiting } = await runtime.call("plugin.imported", { import: id }, { actor: owner });
await runtime.call("plugin.approve", {
  import: id,
  digest: waiting.digest,
  integrations: [{ name: "tickets", tools: ["find"] }],
  agents: [{ name: "checker", tools: ["read_workflow"] }],
}, { actor: owner });
```

- **`digest` is the copy they read.** When another came meanwhile, the yes is refused (`changed`).
- **Each tool of a server is named.** `*` isn't taken, so one the server adds later does nothing
  until somebody names it: approve the same `digest` again, and update the plugin. `plugin.tools`
  says what a server offers: asked with no key before it's installed, and after that, what it listed
  to whoever connected it.
- **Its agents get none of the app's tools** but those named here.

After the yes it's a plugin of that space, for `plugin.install`, `plugin.update` and
`plugin.remove`. An org that approves its spaces' integrations still approves the server too, unless
whoever installs it runs the org.

`plugin.refuse` says no to what waits, or forgets a plugin that isn't installed.

### What it's held to

- **Its agents are from outside, for good.** They reach no Personal space, no tool that's kept from
  such agents (a computer's, a routine's), and no integration but the plugin's own. It gets an entry
  of its own even where the space has that server already.
- **It has no prices,** whatever its files say. That's asked again as it's installed. Its agents' AI
  costs the usual.
- **One space only,** and not a Personal one when it has agents.
- **A skill is read by every agent of its space,** those of your own too. That's what the yes is
  for.

### Newer versions

A day after the last look, while the org is open, and when someone calls `plugin.check`, the app
looks for a later commit that changed the folder, or a later version in the registry. It's brought
and waits like the first one, with what's different beside it. The approved copy goes on until
there's a yes, and then until someone updates the plugin. A version that was refused isn't brought
again by itself.

One brought at a commit's own address follows nothing, and the commit has to be in the repository's
main branch: GitHub answers for anyone's fork of it too, under the same name. A repository that
isn't the same one any more, though it has the name, is refused. A server the registry took down
says so on both pages: nobody approves or installs it from then on, and what was installed stays
until someone removes it.

### The registry's list, for many orgs

An app with many orgs keeps one copy of the registry's list in its [directory](many-orgs.md), which
the registry asks for and which works when the registry doesn't answer:

```ts
resources: {
  directory: {
    mcpRegistry: {},
  }
}
```

The first copy is read a minute at a time, every 5 minutes. After that, what changed is asked for
each hour. Only servers with an https address are found. One the registry takes down leaves the
search, and an org that has it is told within the hour it's open. Without a copy, `plugin.search` is
refused (`off`), and a server is brought by its name.

### Reaching GitHub

Only `api.github.com`, `raw.githubusercontent.com` and the registry are reached, over https and
never at a private address. Files are read one by one, each held to the hash the commit has of it,
up to 2,000 in a folder and 4 MB in all. GitHub's API answers 60 requests an hour from an address
that gives no token. An import makes about 5, its files apart, and the daily look 2 or more for each
plugin. A token raises that to 5,000. It needs no permission, and private repositories are refused
even when the token could read them:

```ts
pluginImports: {
  github: {
    token: env.GITHUB_TOKEN;
  }
}
```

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
- **For the whole org when it can be.** In the first space someone makes, usually their Personal
  one, it's turned on as that person, when each space has its own of something. One that only a
  space takes is installed there, and its agent answers there. Its agents work in no other space, so
  a partner's like that comes with the app's own plugin beside it, for the whole org: every other
  space has someone to answer. (The app's own, when it's only for a space, leaves the others with no
  agents: give it `"org"` in `where`.)
- **Chosen once.** One that fails is tried again with the same plugin, after a moment or as the org
  opens again.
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
   agents, `"answers"` the default responder.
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
        "doc.workflow": "{{workflow.jobs}}",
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

| Field           | What it says                                                                               |
| --------------- | ------------------------------------------------------------------------------------------ |
| `name`, `title` | what the rule is called by, and what people read of it                                     |
| `on`, `where`   | which events it adds a price to: their type, or several, and a filter over their data      |
| `use`           | or which usage it prices, in the plugin's own space: a filter over each entry an event has |
| `once`          | charge one time for each value of this field of the event's data, however often it's seen  |
| `type`          | the type of the entry it adds: `plugin`, unless said                                       |
| `cost`, `price` | what it costs the business, and what it takes from the credits                             |
| `max`           | the most one price may be                                                                  |

`cost` and `price` are formulas: a number, a field, or `$add` or `$multiply` of a list of those. A
rule reads `$doc.…`, the document the event is about (`$doc.fields.pages`). One with `use` reads
`$cost` and `$price`, as they were before the rule, and what the entry holds (`$use.quantities.…`),
and then has a `max`.

A rule is tied to the plugin: to one of its workflows (`doc.workflow`), or to its own agents
(`tags.agent`). Nobody installs a plugin that prices the rest of their work.

**Who may charge.** The plugins an app offers in its own `plugins` resource may set prices. One
brought from anywhere else may only when the platform has approved that exact version, by the hash
of its files. With
[`@pairz/directory`](https://github.com/pairzhq/pairz/tree/main/packages/directory), staff do that
in the console (`pluginApproved`). When nobody can say, it isn't installed.

**On its workflow.** A column or a field that a price reads isn't taken off without asking: whoever
does it is told which plugin's prices use it. Renaming one changes nothing, since a price holds its
id.

People see each price before they install, by its `title`. A `cost` is the business's own, and is
never shown; a price that follows it says only that it does.
