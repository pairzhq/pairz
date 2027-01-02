---
title: "work-pt-br"
description: "Work's words in Brazilian Portuguese (workflows', column actions' and documents', `workflows.*`, `columnActions.*` and `documents.*`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# work-pt-br

Work's words in Brazilian Portuguese (workflows', column actions' and documents', `workflows.*`,
`columnActions.*` and `documents.*`.

```ts
import { workPtBr } from "@pairz/work/web";
```

## How it works

Work's words in Brazilian Portuguese (workflows', column actions' and documents', `workflows.*`,
`columnActions.*` and `documents.*`: the package's WORDS.md): a feature of the page's, after
`workflowsWeb` and `documentsWeb` and after Pairz's `ptBR`, so an app's own feature after it still
has the last word.

```ts
import { documentsWeb, workflowsWeb, workPtBr } from "@pairz/work/web";
await web({ root, features: [ptBR, webShell, spacesWeb, workflowsWeb, documentsWeb, workPtBr] });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `words` (`columnActions.add`, `columnActions.another`,
  `columnActions.as`, `columnActions.asks`, `columnActions.card`, `columnActions.cardAssignee`,
  `columnActions.cardDescription`, `columnActions.cardDue`, `columnActions.cardIn`,
  `columnActions.cardLabels`, `columnActions.cardTitle`, `columnActions.change`,
  `columnActions.count`, `columnActions.done`, `columnActions.failed`, `columnActions.findCard`,
  `columnActions.itsRuns`, `columnActions.left`, `columnActions.neverRan`, `columnActions.noCards`,
  `columnActions.none`, `columnActions.noneFound`, `columnActions.on`, `columnActions.onFor`,
  `columnActions.openChat`, `columnActions.paused`, `columnActions.pausedFor`, `columnActions.ran`,
  `columnActions.runNow`, `columnActions.running`, `columnActions.runs`, `columnActions.runsGone`,
  `columnActions.sent`, `columnActions.started`, `columnActions.title`, `columnActions.uses`,
  `columnActions.waiting`, `documents.tab`, `workflows.addField`, `workflows.addOption`,
  `workflows.addingCard`, `workflows.asTheir`, `workflows.board`, `workflows.bringBack`,
  `workflows.cancel`, `workflows.card`, `workflows.cards`, `workflows.cardsOf`,
  `workflows.cardsOfAny`, `workflows.changingCard`, `workflows.changingWorkflow`,
  `workflows.checkbox`, `workflows.choice`, `workflows.clearValue`, `workflows.close`,
  `workflows.columnName`, `workflows.date`, `workflows.fieldHolds`, `workflows.fieldMany`,
  `workflows.fieldName`, `workflows.fieldNamePlaceholder`, `workflows.fieldNumber`,
  `workflows.fieldRequired`, `workflows.fieldRequiredFirst`, `workflows.fields`,
  `workflows.fieldsAbout`, `workflows.findCard`, `workflows.findCardFor`, `workflows.findSpace`,
  `workflows.foundNone`, `workflows.inUse`, `workflows.inUseConfirm`, `workflows.inUseKeep`,
  `workflows.link`, `workflows.linkedFrom`, `workflows.lookingAtWorkflows`,
  `workflows.makingWorkflow`, `workflows.moreSpaces`, `workflows.moveDown`, `workflows.moveUp`,
  `workflows.movingCard`, `workflows.nameNeeded`, `workflows.needed`, `workflows.no`,
  `workflows.noCards`, `workflows.noFields`, `workflows.noValue`, `workflows.notLink`,
  `workflows.notNumber`, `workflows.number`, `workflows.oldChoice`, `workflows.openLink`,
  `workflows.optionNeeded`, `workflows.optionNumber`, `workflows.options`, `workflows.ownerLeft`,
  `workflows.readingWorkflow`, `workflows.rename`, `workflows.save`, `workflows.seenBy`,
  `workflows.setup`, `workflows.setupColumns`, `workflows.setupColumnsAbout`,
  `workflows.setupDelete`, `workflows.setupDeleteAbout`, `workflows.setupDeleteButton`,
  `workflows.setupOthers`, `workflows.setupRead`, `workflows.setupSeen`, `workflows.setupSeenAbout`,
  `workflows.showOlder`, `workflows.space`, `workflows.spaces`, `workflows.stageBacklog`,
  `workflows.stageBlocked`, `workflows.stageDoing`, `workflows.stageDone`, `workflows.stageOf`,
  `workflows.stageReview`, `workflows.stageTodo`, `workflows.tab`, `workflows.takeOff`,
  `workflows.takenOff`, `workflows.takenOffAbout`, `workflows.text`, `workflows.thisField`,
  `workflows.thisOption`, `workflows.unseenCard`, `workflows.unseenCards`,
  `workflows.unseenWorkflow`, `workflows.watch`, `workflows.watchAbout`, `workflows.watchNone`,
  `workflows.watching`, `workflows.whose`, `workflows.whoseAll`, `workflows.whoseFirst`,
  `workflows.whoseNone`, `workflows.workingOnWorkflow`, `workflows.yes`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/work@1.0.0-rc.134`, for `pairz` `1.0.0-rc.134`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
