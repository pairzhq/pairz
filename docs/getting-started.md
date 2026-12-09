---
title: "Getting Started: one app, for people and for AI"
description: "Build a salon's bookings on Pairz with your coding agent, and learn to review what it writes. Staff book on a web page; the salon's own agent, ChatGPT, Claude and Gemini over MCP, a chat on its site and WhatsApp book too, through the same Actions, under the same rules, on one record."
section: Getting Started
order: 1
status: stable
---

# Getting Started: one app, for people and for AI

You write an app once. People use it, and so do its own agents and everyone else's assistants
(ChatGPT, Claude, any MCP client): the same Actions, the same rules, one record of who did what for
whom.

In this guide that app is a hair salon's bookings. Its staff book on a web page. Its own agent books
in a chat. ChatGPT, Claude and Gemini book over MCP, a widget draws the bookings inside the
assistant, visitors book from a chat on the salon's site, and customers book on WhatsApp. Nobody
writes the booking twice, and by chapter 6 one test drives the page, the agent and an assistant at
once, and proves the rules held at each.

## Who this is for

For people who build with a coding agent (Claude Code, Codex, Cursor, Gemini) and review what it
writes. Your agent gets Pairz's [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md)
and the reference, installed with the package. You get this guide: what to ask for, why the code
comes back shaped the way it does, what Pairz guarantees and what it leaves to the code, and how to
check it works.

Pairz is built to be read that way. Each kind of code has one place (a collection's type in
`collections/`, business logic in `actions/`, the rules in `resources/shared.ts`), so you know where
to look and the agent knows where to write. Names are checked when the app compiles. Every test runs
offline, without an API key, so the agent can run every check you'd run yourself. Two tests in every
app read its features as a tool would and hold them to their boundaries. An app that grows for years
stays one you can review.

## How Pairz works, in one minute

An app is a set of **features** that a **runtime** runs. A feature is an area of the app, its data,
rules, Actions and screens, made of six primitives, all plain objects:

| Primitive      | What it is                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------- |
| **Collection** | documents with a JSON Schema, read and written with the MongoDB collection API                    |
| **Action**     | something that can be done, by name, with an input schema and who may call it (`allow`)           |
| **Processor**  | what happens when events happen: it hears the events it names, at least once, in order            |
| **View**       | how data shows in one place: text for a model or the terminal, React for the web                  |
| **Resource**   | configuration as named plain objects, by kind (`agents`, `tools`…), which a later feature patches |
| **Adapter**    | one implementation of a port, by name: a model provider's protocol, an email service              |

Around them, the runtime keeps one contract for every caller:

- **Who, for whom, where.** Every call carries an actor: a person, a contact from outside, or an
  agent working for one of them. It also says where the work is (a space).
- **The rules, at the data.** Reads come back filtered by what the actor reaches, and writes are
  checked, whichever way the call came in.
- **The record.** Every write records an event in the same commit, naming its actor. "Who booked
  Tuesday, for whom?" always has an answer.

Every way in is a thin feature over that contract: the web, MCP, a site's chat, WhatsApp. The
salon's own agent is one more caller, not the app's center.

## What you need

- Node 24 or newer.
- A coding agent, if you like. Each chapter gives the request for it.
- An OpenAI API key is optional. Without one, the salon's agent answers with Pairz's offline model,
  which calls a tool when your message names it ("list slots"). Every test runs without a key: a
  scripted model plays the agent's part.

## Start

```sh
npx pairz@next init salon
cd salon
npm run check
npm run dev
```

`pairz init` writes a small app (an orders feature with a collection, a query, an Action, a web View
and a test), installs it and assembles its features. `npm run check` checks the generated files,
types, unused code, lint, formatting and the tests. `npm run dev` serves the app and prints its
address: open it and sign in by name, on this machine. [The compiler](guides/the-compiler.md)
explains the layout and the commands.

Give the project its own guide, as AGENTS.md says: an `AGENTS.md` at its root that points your agent
at `node_modules/pairz/AGENTS.md` and says how the app is checked, and a `CLAUDE.md` holding the one
line `@AGENTS.md`.

## The course

The code at the end of each chapter is a tag of the course repository, `copilotzhq/salon-course`:
`chapter-0` is the app as `init` makes it, with its guide, and `chapter-1` to `chapter-10` follow
the chapters. Each chapter's `package-lock.json` pins the Pairz and the packages it was checked
with, so `npm ci` installs exactly those. To start where a chapter ends:

```sh
git clone https://github.com/copilotzhq/salon-course && cd salon-course
git switch -c my-salon chapter-1
npm ci
npm run check
```

`npm run check` generates the features' entry points (`.pairz/build/`, which isn't committed) before
it checks them. `npm update` moves the app to the newest Pairz 1; if `npm run check` then says the
generated names are stale, `npx pairz gen` writes them again.

Each chapter goes the same way, and each is also a video:

1. **The pain:** what goes wrong without it.
2. **The problem:** what the app needs instead.
3. **The request:** what to ask your coding agent, and which pages it should read.
4. **The solution:** the files, why each is shaped so, and what Pairz guarantees.
5. **Review it:** what to check in the diff your agent hands back.
6. **Check it works:** `npm run check`, the chapter's test, and one run of the app.
7. **What this unlocks,** and **your challenge.**

Each chapter adds one test file, `tests/<chapter>.test.ts`, and leaves the earlier ones as they are:
what each chapter promised is still checked at the end.

## The chapters

**Part 1: one app**

1. [One booking](getting-started/01-one-booking.md): the starter becomes the salon's bookings: a
   collection from its type, an Action that books a slot once, a View, and the salon's week as a
   setting. Sam books, and the record says he did.
2. [Who sees what](getting-started/02-who-sees-what.md): staff and customers, a space for the desk,
   and one rule at the data that filters every read and checks every write, whoever calls.

**Part 2: the ways in**

3. [Its own web page](getting-started/03-its-own-web-page.md): the desk on the web: a Bookings tab
   in Pairz's web shell, made of the toolkit's pieces, reading as its reader, live. Its buttons are
   the same Actions.
4. [Its own agent](getting-started/04-its-own-agent.md): the concierge: the salon's agent, its tools
   (one of them an Action, by name), a View for each that the model reads, acting for whoever it
   talks with.
5. [ChatGPT, Claude and Gemini, over MCP](getting-started/05-chatgpt-claude-and-gemini-over-mcp.md):
   the concierge's tools, opened to assistants outside. Each conversation is a contact with a chat
   of its own, under the same rules.
6. [The same bookings, every way in](getting-started/06-the-same-bookings-every-way-in.md): the
   payoff: one test drives the page, the agent and an assistant at once, reads the record of who
   acted for whom, and proves the rules held at each.
7. [A widget in the assistant](getting-started/07-a-widget-in-the-assistant.md): the desk's
   bookings, drawn inside ChatGPT and Claude, with buttons only the person can press.
8. [A chat on your site](getting-started/08-a-chat-on-your-site.md): anyone who opens the salon's
   site chats with the concierge, and books beside the chat.
9. [WhatsApp](getting-started/09-whatsapp.md): a number open to anyone, with Meta's webhook and API
   played locally in the tests.

**Part 3: online**

10. [Shipping the salon](getting-started/10-shipping-the-salon.md): SQLite, then PostgreSQL with a
    lease for deploys, a secret that keeps conversations themselves, and a public origin with staff
    invited by email.

Coming: **11. Signed in from ChatGPT and Claude**, once MCP has sign-in. The assistant books for the
customer by name, and the record says so.
