---
title: "Chapter 10: Documents"
description: "Pairz's documents, composed rather than written: Markdown in a space, every save a version that says who and for whom, saves from one version merged line by line or refused, and five tools for the agents. North's edit is a version like anyone's, by North, for Ana."
section: Build Compass
order: 100
status: stable
---

# Chapter 10: Documents

> Part 3 · Code: `chapter-10` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [documents](../../reference/plugins/documents.md),
> [documents on the web](../../reference/plugins/documents-web.md)

## The pain

A plan written in a chat scrolls away, and a plan pasted into a doc somewhere else leaves the app's
rules behind. When two people edit the same text, the second save wipes out the first. When an agent
edits it, nobody can tell afterwards which lines it changed, or for whom.

## The problem

You want documents that live in a space, beside the board, under the same rule. Every save should be
a version that says who saved it and for whom. Two saves that started from the same version should
merge when they change different lines, and be refused, with nothing written, when they change the
same ones. Agents should edit through tools, as themselves for their person. And you shouldn't write
any of it: Pairz has it.

## The request

```text
Read node_modules/pairz/AGENTS.md and the documents and documents-web plugin pages
(node_modules/@pairz/work). Add `@pairz/work`'s `documents` to the app after the board, and
`documentsWeb` to the browser's plugins; give the team the five document tools; add production's
paragraph on the document to the charter. Test that two saves from one version merge, saves of
the same lines are refused, and North's edit is a version, by North for Ana.
```

This part of the track is mostly configuration. Pairz's plugins are composed and set up, not
rebuilt. Your agent reads each one's contract from its reference page, and your review checks that
it used the plugin rather than writing its own.

## The solution

Seven files change: `git diff chapter-9 chapter-10`. None of them is document code.

### One plugin, composed

`package.json` adds `"@pairz/work": "^1.0.0-rc.87"`, the same range as `pairz`: Pairz's product
packages ship at Pairz's version. `app.ts` lists `documents` after the board:

```ts
import { documents } from "@pairz/work";
```

```ts
board,
documents,
compass,
settingsPlugin(settings),
```

`front.ts` adds `documentsWeb` after the board's tab. It gives each space a Documents tab, and each
document a page of its own (`/document/<id>`) with an editor, Write, Preview and Split, and its
History. It also shows how a document tool's call looks in a chat.

### The team's tools

Pairz's plugins offer their tools to every agent where they work; you list your own plugin's tools.
The board is Compass's own plugin, so chapter 5 listed its six. `@pairz/work` already offers its
five document tools to every agent in a space, so listing them changes nothing. This chapter still
appends them to the team's `TOOLS`, so each agent's tools read in one place:

<!-- cleanup: the course drops the five document tools from TOOLS and relies on @pairz/work's offer, as memory's tools already do; remove this excerpt and the sentence before it then. -->

```ts
const TOOLS = [
  "send_message",
  "list_conversations",
  "read_conversation",
  "list_boards",
  "read_board",
  "create_board",
  "create_card",
  "update_card",
  "move_card",
  "list_documents",
  "read_document",
  "edit_document",
  "append_document",
  "write_document",
];
```

The charter gains production's paragraph on the document, now that the tools exist. "The board
carries the work, not the chat" becomes "The board and the document carry the work", and after the
board's paragraph comes this one, as the agents read it:

```text
**The document** (`list_documents`, `read_document`, `edit_document`, `append_document`,
`write_document`): the deliverable, one per thing being made, and its working memory: the
current draft, argument, decision and open questions. Read it before you edit; keep others' work
(edit or append rather than rewrite it whole); change only your part; leave it coherent. Every
save is a version people can compare. Improve it instead of starting a rival copy in the chat,
and link it when you mention it.
```

### The tests

`tests/10-documents.test.ts` has two tests. In the first, Ana and Bruno both open version 1 of
Launch's plan and save:

```ts
await save(a, "Goal: ship Friday.\nOwner: Ana and Bruno.\nRisk: none yet.");
const merged = await save(b, "Goal: ship Friday.\nOwner: Ana.\nRisk: the venue.");
assert.equal(merged.version, 3);
assert.equal(merged.merged, true);
assert.equal(merged.text, "Goal: ship Friday.\nOwner: Ana and Bruno.\nRisk: the venue.");

await assert.rejects(save(a, "Goal: ship Friday.\nOwner: Ana.\nRisk: the budget."), {
  code: "conflict",
  message: /^Bruno saved version 3 since you started from version 1, changing the same lines\./,
});
```

Ana changed the owner and Bruno the risk, so both changes are in version 3. Ana's next save, still
from version 1, changes the risk too, the same line Bruno changed, so it's refused.

In the second, North is asked to note a risk, and edits the document:

```ts
const edit = { document: "Launch plan", old: "Risk: none yet.", new: "Risk: rain." };
script.push({ tool: "edit_document", input: edit }, "Added the risk.");
```

```ts
// A version like anyone's, saying who saved it and for whom; on the record as North's, for Ana.
const saved = (await store.events(0)).findLast((e) => e.type === "documentVersion.created");
const version = saved?.data.doc as { version: number; text: string; by: string; for: string };
assert.deepEqual(
  [version.version, version.text, version.by, version.for],
  [2, "Goal: ship Friday.\nOwner: Ana.\nRisk: rain.", "agent:north", "person:ana"],
);
assert.equal(saved?.actor?.id, "north");
assert.equal(personOf(saved?.actor), "ana");
// What North read back: the save, as a version.
assert.match(north.sent[1].messages.at(-1)?.text ?? "", /as version 2: \+1 −1 lines\.$/);
```

### What Pairz guarantees

- **Saves merge line by line against the version each started from.** Ana's change to one line and
  Bruno's to another, both from version 1, make version 3 with both.
- **Changes to the same lines are refused, with nothing written.** The refusal says who saved since,
  and what to do: "Bruno saved version 3 since you started from version 1, changing the same lines.
  Nothing was saved: keep yours over theirs, take theirs, or merge them by hand."
- **Every save is a version that says who, and for whom.** North's edit is version 2,
  `by: "agent:north"`, `for: "person:ana"`, and on the record as North's for Ana. North reads back
  "Saved [Launch plan](/document/…) as version 2: +1 −1 lines."
- **Documents live in spaces,** under the same rule as the board's: the plugin says so itself.

## Review it

1. **Compose Pairz's plugin; don't rebuild it** (AGENTS.md, "Entry points": "Product packages ship
   at the same version": `@pairz/work`'s `boards` and `documents`). No document code in the diff.
2. **Plugins in order, front ends in the browser's list** (AGENTS.md: "`app.ts` lists the plugins in
   order"): `documents` in `plugins()`, `documentsWeb` in `front`.
3. **Pairz's plugins offer their tools; you list your own.** An agent's `tools` names your plugins'
   tools. A tool a Pairz plugin offers doesn't need listing, and listing it changes nothing.
4. **The charter names only tools that exist,** now with the document's.
5. **Names match the reference, not memory:** `document.create { in, title, text }`,
   `document.save { document, base, text }`, `edit_document { document, old, new }`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ saves from one version merge; saves of the same lines are refused, saying who (81.512709ms)
✔ North's edit is a version of its own, by North, for Ana (55.248875ms)
ℹ tests 20
ℹ pass 20
ℹ fail 0
```

In the browser (`PORT=8910 npm start`, signed in as `ana`), a document made and saved twice from
version 1, through the page's own session, as a script of hers would, then the Documents tab and the
document's page, as their text:

```text
made: {"document":"525eaaee-…","title":"Launch plan","version":3,"added":1,"removed":1,"merged":true,"text":"# Launch plan\n\nGoal: ship Friday.\nOwner: Ana and Bruno.\nRisk: rain.…
tab: Personal | … | Channels | Board | Documents | Settings | The work itself, written down: people and agents here read and improve the same documents, and every save is a version. | New document | Launch plan | Goal: ship Friday. Owner: Ana and Bruno. Risk: rain. | …
document: Personal · Documents | History | Saved | Version 3 · You · | now | Write | Preview | Split | 11 words | 67 bytes | Made by you just now
```

The document's page shows version 3, merged: both changes, with History to compare the versions.

In the terminal, offline, naming a tool makes the offline model call it:

```text
ana → north › list documents
  ⚙ north: list_documents → No documents here yet. write_document m…
north › The tool says: No documents here yet. write_document makes one.
```

## What this unlocks

- **The work, written down, beside the board.** Plans, decisions and drafts live in documents that
  people and agents improve together.
- **No lost saves.** Two people, or a person and an agent, never overwrite each other silently.
- **A history of who changed what, for whom.** Every version says it.

## Your challenge

Ask North to "append the risks we discussed to the launch plan" in a chat with a key, while you edit
the same document in the browser. Then open its History: which version is whose, and for whom? If
your save and North's touched the same lines, what did each of you see?

Next, long conversations.
