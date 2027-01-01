---
title: "work-pt-br"
description: "Work's words in Brazilian Portuguese (boards', column actions' and documents', `boards.*`, `columnActions.*` and `documents.*`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# work-pt-br

Work's words in Brazilian Portuguese (boards', column actions' and documents', `boards.*`,
`columnActions.*` and `documents.*`.

```ts
import { workPtBr } from "@pairz/work/web";
```

## How it works

Work's words in Brazilian Portuguese (boards', column actions' and documents', `boards.*`,
`columnActions.*` and `documents.*`: the package's WORDS.md): a feature of the page's, after
`boardsWeb` and `documentsWeb` and after Pairz's `ptBR`, so an app's own feature after it still has
the last word.

```ts
import { boardsWeb, documentsWeb, workPtBr } from "@pairz/work/web";
await web({ root, features: [ptBR, webShell, spacesWeb, boardsWeb, documentsWeb, workPtBr] });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `words` (`boards.addField`, `boards.addOption`,
  `boards.addingCard`, `boards.bringBack`, `boards.cancel`, `boards.changingBoard`,
  `boards.changingCard`, `boards.checkbox`, `boards.choice`, `boards.clearValue`, `boards.close`,
  `boards.date`, `boards.fieldHolds`, `boards.fieldName`, `boards.fieldNamePlaceholder`,
  `boards.fieldNumber`, `boards.fieldRequired`, `boards.fieldRequiredFirst`, `boards.fields`,
  `boards.fieldsAbout`, `boards.fieldsMenu`, `boards.fieldsOf`, `boards.inUse`,
  `boards.inUseConfirm`, `boards.inUseKeep`, `boards.link`, `boards.lookingAtBoards`,
  `boards.makingBoard`, `boards.moveDown`, `boards.moveUp`, `boards.movingCard`,
  `boards.nameNeeded`, `boards.needed`, `boards.no`, `boards.noValue`, `boards.notLink`,
  `boards.notNumber`, `boards.number`, `boards.oldChoice`, `boards.openLink`, `boards.optionNeeded`,
  `boards.optionNumber`, `boards.options`, `boards.readingBoard`, `boards.save`, `boards.showOlder`,
  `boards.stageAbout`, `boards.stageBacklog`, `boards.stageBlocked`, `boards.stageDoing`,
  `boards.stageDone`, `boards.stageMenu`, `boards.stageOf`, `boards.stageReview`,
  `boards.stageTodo`, `boards.tab`, `boards.takeOff`, `boards.takenOff`, `boards.takenOffAbout`,
  `boards.text`, `boards.thisField`, `boards.thisOption`, `boards.workingOnBoard`, `boards.yes`,
  `columnActions.about`, `columnActions.add`, `columnActions.another`, `columnActions.as`,
  `columnActions.asks`, `columnActions.card`, `columnActions.cardAssignee`,
  `columnActions.cardDescription`, `columnActions.cardDue`, `columnActions.cardIn`,
  `columnActions.cardLabels`, `columnActions.cardTitle`, `columnActions.change`,
  `columnActions.count`, `columnActions.done`, `columnActions.failed`, `columnActions.itsRuns`,
  `columnActions.left`, `columnActions.neverRan`, `columnActions.noCards`, `columnActions.none`,
  `columnActions.noneYours`, `columnActions.on`, `columnActions.onFor`, `columnActions.openChat`,
  `columnActions.paused`, `columnActions.pausedFor`, `columnActions.ran`, `columnActions.runNow`,
  `columnActions.running`, `columnActions.runs`, `columnActions.runsGone`, `columnActions.sent`,
  `columnActions.started`, `columnActions.title`, `columnActions.uses`, `columnActions.waiting`,
  `documents.tab`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/work@1.0.0-rc.132`, for `pairz` `1.0.0-rc.132`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
