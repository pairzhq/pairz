---
title: "contacts"
description: "Contacts: people outside the org who talk to its agents, such as a WhatsApp customer writing to a business's number."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# contacts

Contacts: people outside the org who talk to its agents, such as a WhatsApp customer writing to a
business's number.

```ts
import { contacts } from "pairz/features/contacts";
```

## How it works

Each is its own kind of actor, `{ kind: "contact", id }`, never a person: every Action and query
stays shut to them unless it says otherwise (`peopleOrContacts`, as `chat.send` does), and nothing
that checks for a person finds one.

- **A contact** is made by trusted code that proved who they are (`contact.start`; Meta's signed
  webhook names the phone), with its record (`contact`) `in` the line's space: its members read it.
- **Their chat** (`contact.chat`) is opened in that space and shared with them on its own: they
  reach it, its messages and files, and nothing else; the space's members reach it as any chat
  there. An agent working for a contact reaches what both reach: that chat.
- **Agents are told** who they're talking with (the `contact` context), and see them by name
  ("People here: Ana": a `names` source, `contact:`); working in a chat's staff notes (chat's
  `chat.notes`), whose chat it is and what was said there lately (the `notes` context).
- **Erasing one** (`contact.forget`, by its space's managers) ends its access at once and deletes
  its record, and with `chats` its chats.
- **Lines** bring contacts in: WhatsApp's, the phone's, MCP's and the web's (`webLines`, in the web
  interface: visitors of a page) are interfaces of their own; contacts keeps what every line shares.

```ts
features: [models, chat, ...access]   // access brings contacts
resources: { spaces: { support: { name: "Support", agents: ["guide"] } } }
```

## What it keeps

It keeps 1 collection, on the record: every change to it is an event.

| Collection | Kept as   | Fields                    |
| ---------- | --------- | ------------------------- |
| `contact`  | documents | `at`, `in`, `name`, `via` |

The access rules cover `contact`: each document is in a space, and only those who reach the space
reach it.

Its named queries read for callers, as the rules let them:

| Query           | Who outside runs it                            |
| --------------- | ---------------------------------------------- |
| `contact.names` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 3 Actions, people may call 1; agents, contacts and someone signed out may call none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                           |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | ---------------------------------------------------------------------- |
| `contact.forget` | yes    | no    | no      | no     | no  | no      | Erases a contact: its access, its record, and with `chats`, its chats. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `contact.chat` and `contact.start`: its features, its schedules and
the system.

| Action the app calls | What it does                                                 |
| -------------------- | ------------------------------------------------------------ |
| `contact.chat`       | Opens a chat for a contact, shared with them.                |
| `contact.start`      | Makes a contact: someone outside the org who came by a line. |

What each Action takes (`features.json` has each whole schema):

| Action           | Required        | Optional                   |
| ---------------- | --------------- | -------------------------- |
| `contact.chat`   | `contact`, `in` | `agent`, `thread`, `title` |
| `contact.forget` | `contact`       | `chats`                    |
| `contact.start`  | `in`, `via`     | `id`, `name`               |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:contact`, `context:notes`.
- **Front ends:** [`contacts-web`](contacts-web.md).
- **What it adds to resources:** `context` (`contact`, `notes`), `names` (`contact`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`spaces`](spaces.md): add it too.

It ships with `pairz@1.0.0-rc.108`.

## Listing

It keeps every listing rule.
