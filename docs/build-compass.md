---
title: "Build Compass: a workspace for people and agents"
description: "The deep track, on Pairz 1.0: build Compass, where people and a team of AI agents share a board, chats and documents, with your coding agent. Each chapter gives the request to make, the code that should come back and why, and how to review it."
section: Build Compass
order: 1
status: stable
---

# Build Compass: a workspace for people and agents

Compass is a workspace where people and a team of AI agents work together. They share a board of
cards, chats, documents and what the team remembers. In this track you build it on Pairz 1.0, in 20
chapters, the way production Compass is built:

- **Pairz's own features, composed and configured:** chat, spaces, history, memory, sign-in and
  more.
- **Compass's own code where it is the product:** the team of agents, their charter, the org's
  brief, the tiers.
- **One feature built by hand, the board,** because the app you build next will look more like a
  board than like a chat.

You build it with a coding agent. Your agent reads Pairz's guide and reference; you read this track.
Each chapter says what to ask for, what should come back and why, and how to check it.

## What you'll build

**Part 1: One app, for people and for AI** (chapters 1–6). Compass starts with North, its lead
agent, and a board of cards. By chapter 6, one card goes through every way in. North adds it for
Ana, Ana starts it on the web, and a script with her developer key finishes it, through the same
Action, under the same rule, and the record names each of them. An assistant outside Compass reads
it over a public MCP server, and can't change it.

**Part 2: A team of agents** (7–9). North gets a charter and today's date in its prompt, then three
teammates, East, South and West, that it can ask at the same time. The org's owners write a brief
that every agent reads.

**Part 3: Work that lasts** (10–13). Documents with versions, long conversations kept short for the
model, memory across chats, and skills and routines that run on a schedule.

**Part 4: Agents in the world** (14–16). Searching the web and reading pages safely, a computer the
agents work on with your approval, and tiers that let people bring their own AI plans.

**Part 5: Many people, shipped** (17–20). Sign-in and invitations, many orgs and who pays,
PostgreSQL and metrics, and, last, Pairz's own board swapped in for yours.

## Who it's for

Developers who build with a coding agent and stay responsible for what it writes. You don't need to
know Pairz. You need to read TypeScript and run Node.

The track is written for the reviewer. Your agent gets the facts it needs from
`node_modules/pairz/AGENTS.md` and the reference pages. Each chapter gives you what you need to
judge its work:

- the request to give your agent, naming the reference pages it should read;
- the files that should come back, and why each is shaped so;
- what Pairz guarantees, so you know what you don't have to check;
- a checklist for the diff, each item tied to a rule in AGENTS.md;
- the tests and the run that show it works.

You can write the code yourself too. The chapters show every file that matters.

## How to use it with your agent

Each chapter keeps the same rhythm: the pain, the problem, **the request**, the solution, **review
it**, check it works, what this unlocks, and your challenge.

1. Start where the last chapter ended: your own branch, or the course's tag.
2. Give your agent the request. It reads AGENTS.md and the pages the request names, writes the code,
   and runs `npm run check` until it passes.
3. Review its diff with the chapter's checklist. Compare it with the course's:
   `git diff chapter-1 chapter-2` shows everything chapter 2 changed.
4. Run it as the chapter does.

Pairz decides a lot up front, and that keeps a review short. Each kind of code has one place: a
collection in `collections/`, an Action in `actions/`, a rule in `feature.ts`. A diff that puts
something elsewhere stands out. The rules about who sees what live with the data, not in each
endpoint, so a new way in can't forget them. `npm run check` fails when generated files are stale,
when a feature reaches into another's code, or when a declaration has a problem. And AGENTS.md and
the reference ship inside the package, so your agent reads the Pairz you installed, not the one it
remembers.

## How Pairz works, in one minute

An app is a list of **features** that a **runtime** runs. A feature is an area of the app, its data,
rules, Actions and screens, made of six primitives, all plain objects:

| Primitive      | What it is                                                                       |
| -------------- | -------------------------------------------------------------------------------- |
| **Collection** | documents with a JSON Schema; every write records an event in the same commit    |
| **Action**     | something that can be done, by name, with an input schema and who may call it    |
| **Processor**  | what happens when events happen: it runs after the commit, at least once         |
| **View**       | how data shows in one place: text for a model or the terminal, React for the web |
| **Resource**   | settings as named plain objects; a later feature patches an earlier one's        |
| **Adapter**    | one implementation of a port: a model provider, an email service                 |

The runtime keeps one contract for every caller:

- **Who, for whom, where.** Every call carries an actor: a person, a contact from outside, or an
  agent working for one of them. It also says where the work is: a space.
- **The rules, at the data.** Reads come back filtered by what the actor reaches, and writes are
  checked, whichever way the call came in.
- **The record.** Every write is an event that names its actor, so "who moved this card, for whom?"
  always has an answer.

## What you need

- Node 24 or newer, and a coding agent.
- An OpenAI API key is optional. Without one, the agents answer with Pairz's offline model, and no
  test needs a key: a scripted model plays the agents' part.

Chapter 1 starts the app with Pairz's template:

```sh
npx pairz@next init compass
```

`next` is Pairz 1's newest release candidate; once 1.0 ships, it's `npx pairz@latest`.

The code at the end of each chapter is a tag of the course repository, `copilotzhq/compass-course`,
on its `pairz-1.0` branch: `chapter-0` is its README, and `chapter-1` to `chapter-20` follow the
chapters. Each chapter's `package-lock.json` pins the Pairz and the packages it was checked with, so
`npm ci` installs exactly those. To start a chapter where the last one ended:

```sh
git clone https://github.com/copilotzhq/compass-course && cd compass-course
git switch -c my-chapter-2 chapter-1
npm ci
npm run check
```

`npm run check` generates the features' entry points (`.pairz/build/`, which isn't committed) before
it checks the generated files, types, lint and formatting, then runs the tests, offline.
`npm update` moves the app to the newest Pairz 1; if `npm run check` then says the generated names
are stale, `npx pairz gen` writes them again. `npm run dev` serves Compass on the web, and
`npm run terminal` opens it in your terminal.

A feature that's missing a setting starts with that part off, and says so once at start. The tests
and the terminal run with no key and no public address, so from chapter 6 on they print lines such
as:

```text
pairz: mcp: its servers are off until the links resource (its origin and secret) is set: their ids are made with it
pairz: memory-extraction: off until the memory resource has its extractor model
```

They're expected. Each names what would turn that part on.

The course's earlier edition, where you rebuilt Pairz's features yourself on rc.29, is its
`lesson-*` tags.

## The chapters

**Part 1: one app for people and for AI**

1. [Start Compass](build-compass/part-1-one-app-for-people-and-for-ai/01-start-compass.md): start
   Compass from Pairz's template, with North, its first agent, in a feature of Compass's own. One
   list of features runs on the web, in the terminal and in the tests, and the record says North
   answered Ana, for her.
2. [The board's data, and who sees it](build-compass/part-1-one-app-for-people-and-for-ai/02-the-boards-data-and-who-sees-it.md):
   the board's data: boards and cards typed in TypeScript, saved directly, and one rule at the data
   that filters every read and checks every write, whoever calls. Ana adds a card; Bruno, outside
   the space, doesn't see it.
3. [Moving a card: an Action, a rule, a Processor](build-compass/part-1-one-app-for-people-and-for-ai/03-moving-a-card.md):
   moving a card is more than a save: an Action that places it among its neighbours in one
   transaction, a rule at the data that lets only that Action move a card and keeps every card in
   one of its board's columns, and a Processor that counts what's done, however a card moved.
4. [The board on the web](build-compass/part-1-one-app-for-people-and-for-ai/04-the-board-on-the-web.md):
   a Board tab on every space's page: a live View that reads the board as the person sees it, a card
   form whose refusals land under their fields, a Move menu that calls card.move, and a delete that
   asks first. No CSS: the toolkit's pieces and Compass's theme.
5. [The board for North](build-compass/part-1-one-app-for-people-and-for-ai/05-the-board-for-north.md):
   North gets the board's six tools, by @pairz/work's names: reads that show the model a board as
   text, plain saves as North for Ana, and move_card as the card.move Action. Every refusal reaches
   the model in words, and North can't work where Ana doesn't reach.
6. [Every way in, one record](build-compass/part-1-one-app-for-people-and-for-ai/06-every-way-in-one-record.md):
   developer keys and a public MCP server. A script with Ana's key finishes the card North added and
   Ana started, through the same card.move; another script watches it live; an assistant outside
   reads the board over MCP and can't write. The record names North for Ana, Ana, and her key.

**Part 2: a team of agents**

7. [North's charter, and today](build-compass/part-2-a-team-of-agents/07-norths-charter-and-today.md):
   the team's charter in every agent's prompt, in the part that stays the same and stays cached, and
   today's date after the conversation, new each turn. Two context Views, and /prompt to see exactly
   what an agent is sent.
8. [East, South and West](build-compass/part-2-a-team-of-agents/08-east-south-and-west.md): North
   gets a team: production Compass's East, South and West, each with its own job and model alias.
   North asks two of them in one step and resumes once, in the open, and an agent reads only the
   conversations everyone where it works could read.
9. [What the org tells its agents](build-compass/part-2-a-team-of-agents/09-what-the-org-tells-its-agents.md):
   the org's owners and admins write a brief that every agent reads, in the cached part of its
   prompt. Setting it is an Action, in person, owners and admins only: a member, a key, or an agent
   working for an owner can't. Then a form, a page of its own, and a welcome.

**Part 3: work that lasts**

10. [Documents](build-compass/part-3-work-that-lasts/10-documents.md): Pairz's documents, composed
    rather than written: Markdown in a space, every save a version that says who and for whom, saves
    from one version merged line by line or refused, and five tools for the agents. North's edit is
    a version like anyone's, by North, for Ana.
11. [Long conversations](build-compass/part-3-work-that-lasts/11-long-conversations.md): Pairz's
    history, configured as production Compass has it: a channel's older messages become an outline
    written by the cheap model, its recent tail goes whole, and zoom opens any line again, down to
    the message. The prompt stays bounded, and nothing is lost.
12. [Memory](build-compass/part-3-work-that-lasts/12-memory.md): Pairz's memory, configured as
    production Compass has it: what the team remembers lives in a space, under the same rule, on the
    record. Recall by words offline and by meaning with a key, memories that arrive on their own
    from the cheap model, and screens where people see them.
13. [Skills and routines](build-compass/part-3-work-that-lasts/13-skills-and-routines.md): know-how
    an agent reads only when a task needs it, and standing instructions that run on a schedule. A
    skill is listed in the prompt by name and read on demand; a routine North schedules is Ana's,
    and runs as her, on time, on the record. Tested with a manual clock.

**Part 4: agents in the world**

14. [The web, safely](build-compass/part-4-agents-in-the-world/14-the-web-safely.md): the agents
    search the web and read pages: Pairz's webTools, with Serper's key, else a Brave Search adapter
    of Compass's own, else DuckDuckGo. A page is data, never instructions; a link into the server's
    network is refused on every redirect; an engine's key never reaches the model.
15. [A computer for your agents](build-compass/part-4-agents-in-the-world/15-a-computer-for-your-agents.md):
    people connect a machine to a space, and its agents run commands, jobs, files and a browser
    there, asking first. Pairz's computers, composed: North's command waits for Ana's yes, North
    can't give it for her, and her yes resumes the same turn.
16. [Tiers, and people's plans](build-compass/part-4-agents-in-the-world/16-tiers-and-peoples-plans.md):
    agents stop naming models: a tier gives each kind of work its model, chosen by the org, a space,
    a conversation or a person, and people's own AI plans run it before the app's key. Pairz's team,
    tiers and accounts, with production Compass's four tiers on OpenAI's models.

**Part 5: many people shipped**

17. [Sign-in and people](build-compass/part-5-many-people-shipped/17-sign-in-and-people.md): people
    sign in with a code mailed to them, their first sign-in making their account, with Google where
    the app has a client, and by name on this machine only. Ana signs up, invites Bruno to Launch by
    his address, and he reads its board only once he accepts.
18. [Many orgs, and who pays](build-compass/part-5-many-people-shipped/18-many-orgs-and-who-pays.md):
    many orgs behind one address, production Compass's way: a directory that signs people in, in
    front of a runtime and a store per org. Every org pays for its models with credits and plans;
    usage lands in the org that used it; a turn with no credits is refused before any model is
    asked.
19. [Shipping it](build-compass/part-5-many-people-shipped/19-shipping-it.md): Compass kept and
    served: SQLite and files on this machine, PostgreSQL with one schema for the directory and one
    for every org, one process writing at a time, measurements over OpenTelemetry, and the check in
    CI. The app's features don't change: the host chooses.
20. [Your board, or Pairz's](build-compass/part-5-many-people-shipped/20-your-board-or-pairzs.md):
    one setting swaps Compass's own board for Pairz's. The same scenario leaves the same record on
    both, because the board kept @pairz/work's names. The one difference is the point: Pairz's
    boards make every write an Action, so a script's plain save is refused.
