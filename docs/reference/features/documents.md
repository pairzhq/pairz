---
title: "documents"
description: "Documents: shared Markdown in a space, for people and agents: the canonical artifact of the thing being made, and its working memory."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# documents

Documents: shared Markdown in a space, for people and agents: the canonical artifact of the thing
being made, and its working memory.

```ts
import { documents } from "@pairz/work";
```

## How it works

- **Every save is a version** (`documentVersion`): who changed what and when, and how many lines; an
  old one comes back as a new one (`document.restore`).
- **Two at once:** a save says the version it started from (`base`). If someone saved since, the
  changes are merged line by line against it: saved together where they touch different lines,
  refused with `conflict` where they touch the same ones, for the person to settle.
- **Before it happens:** who has a document open, and who's editing it, is live (`documentPresence`,
  kept in memory only), on its page.
- **People's Actions:** `document.create`, `document.save`, `document.rename`, `document.delete`,
  `document.restore`, and `document.presence` (open, editing, gone).
- **Agents' tools,** wherever a conversation is in a space: `list_documents`, `read_document`,
  `write_document`, `append_document`, `edit_document`. Each change reads and writes in one
  transaction, so agents never conflict, and it's a version like any.
- **Seen by** a space, several, or all of them (`in`, a list; spaces' `shared` resource): the access
  feature's rules keep every read and write to what the actor reaches; a viewer reads, an editor of
  a space that sees one writes, and anyone who reads it may say they're there. Who may in every
  space on its list deletes it and says who sees it (`seen.set`), its history with it. In the org's
  page, and by who runs the org, one is made for all spaces. Nothing outside writes them directly
  (the REST API, a browser's socket): only the Actions keep every save a version, by whom it was.

Its front end is `documentsWeb` (`@pairz/work/web`); what other code may import,
`@pairz/work/contract`.

```ts
features: [models, chat, ...access, documents];
```

## What it keeps

It keeps 3 collections, 2 of them on the record.

| Collection         | Kept as                    | Fields                                                                                                                           |
| ------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `document`         | documents                  | `createdAt`, `createdBy`, `in`, `savedAt`, `savedBy`, `savedFor`, `size`, `text`, `title`, `version`                             |
| `documentPresence` | in memory, gone on restart | `at`, `document`, `in`, `state`, `who`                                                                                           |
| `documentVersion`  | documents                  | `added`, `at`, `base`, `by`, `document`, `for`, `from`, `in`, `kind`, `merged`, `removed`, `renamed`, `text`, `title`, `version` |

The access rules cover `document`, `documentPresence` and `documentVersion`: each document is in a
space, and only those who reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query                     | Who outside runs it                            |
| ------------------------- | ---------------------------------------------- |
| `document.list`           | people, agents for a person, keys and routines |
| `document.recent`         | people, agents for a person, keys and routines |
| `document.rights`         | people, agents for a person, keys and routines |
| `documentVersion.history` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 7 Actions, people and agents may call 6; contacts and someone signed out may call none.

| Action              | Person | Agent | Contact | Anyone | Key | What it does                                                                                                                   |
| ------------------- | ------ | ----- | ------- | ------ | --- | ------------------------------------------------------------------------------------------------------------------------------ |
| `document.create`   | yes    | yes   | no      | no     | yes | Makes a document in a space.                                                                                                   |
| `document.delete`   | yes    | yes   | no      | no     | yes | Deletes a document and its history.                                                                                            |
| `document.presence` | yes    | yes   | no      | no     | yes | Says who has a document open, and whether they're editing it.                                                                  |
| `document.rename`   | yes    | yes   | no      | no     | yes | Renames a document.                                                                                                            |
| `document.restore`  | yes    | yes   | no      | no     | yes | Brings back an old version of a document, as its next version.                                                                 |
| `document.save`     | yes    | yes   | no      | no     | yes | Saves a document's new text (and title) as its next version, merging with what others saved since the version it started from. |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `document.seen`: its features, its schedules and the system.

| Action the app calls | What it does                                                                       |
| -------------------- | ---------------------------------------------------------------------------------- |
| `document.seen`      | Shows a document to other spaces, its history with it (spaces' seen.set calls it). |

What each Action takes (`features.json` has each whole schema):

| Action              | Required                    | Optional        |
| ------------------- | --------------------------- | --------------- |
| `document.create`   | `in`                        | `text`, `title` |
| `document.delete`   | `document`                  |                 |
| `document.presence` | `document`, `page`, `state` |                 |
| `document.rename`   | `document`, `title`         |                 |
| `document.restore`  | `document`, `version`       |                 |
| `document.save`     | `base`, `document`, `text`  | `title`         |
| `document.seen`     | `id`                        | `in`            |

Agents act through its 5 tools, as whoever they work for:

| Tool              | What it does                                                                                                                                                                       | Calls | Offered to                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------- |
| `append_document` | Add text to the end of a document of this space (by its title or id), after a blank line.                                                                                          |       | every agent, where its `offer` says |
| `edit_document`   | Change part of a document of this space (by its title or id): replace text that occurs exactly once in it (old, copied exactly, with enough around it to be unique) with new text. |       | every agent, where its `offer` says |
| `list_documents`  | List this space's documents, latest saved first: each one's title (a link to it), version, size, who saved it last and when, and how it opens.                                     |       | every agent, where its `offer` says |
| `read_document`   | Read a document of this space, by its title or id: its text (Markdown), with its version and who saved it.                                                                         |       | every agent, where its `offer` says |
| `write_document`  | Make a new document in this space (title and text), or, naming one with document, replace its whole text (and title, if given).                                                    |       | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `tool:append_document`, `tool:edit_document`, `tool:list_documents`,
  `tool:read_document`, `tool:write_document`.
- **Agents' tools:** `append_document`, `edit_document`, `list_documents`, `read_document`,
  `write_document`.
- **Front ends:** [`documents-web`](documents-web.md).

## What it needs

Nothing to set. It reads `agents`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.136`, for `pairz` `1.0.0-rc.136`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
