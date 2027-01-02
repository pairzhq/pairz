---
title: "documents-web"
description: "Documents' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# documents-web

Documents' web front end, for the browser.

```ts
import { documentsWeb } from "@pairz/work/web";
```

## How it works

Documents' web front end, for the browser: a space's Documents tab (spaces' `tabs`: its documents, a
new one in a click, and, beside a chat, the same compact, a document opening there to read), a
document's page (`/document/<id>`: the title in place, a Markdown editor with Write / Preview /
Split, ⌘S saving each version, a draft kept in the browser, who else is in it, the conflict screen
when two saves clash, and History in a drawer: every version, its changes, restoring one), the
command palette's (the web shell's `palette`: going to a document, a new one here, and what to do
with the one open), and agents' calls to the documents tools in a conversation, as compact cards
(chat's `toolViews`).

```ts
await web({ features: [webShell, chatWeb, spacesWeb, documentsWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `document`, `document.history`, `document.palette`, `document.read`,
  `document.rows`, `document.step`, `document.version`, `documents`.
- **What it adds to resources:** `palette` (`documents`), `tabs` (`documents`), `toolViews`
  (`append_document`, `edit_document`, `list_documents`, `read_document`, `write_document`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`documents`](documents.md) and [`web-shell`](web-shell.md): add
them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.136`, for `pairz` `1.0.0-rc.136`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
