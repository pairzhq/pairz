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
  `columnActions.waiting`, `documents.aDocument`, `documents.allSpaces`, `documents.allVersions`,
  `documents.alsoHere`, `documents.and`, `documents.andOthers`, `documents.archived`,
  `documents.asItRead`, `documents.askAgent`, `documents.atMost`, `documents.atVersion`,
  `documents.back`, `documents.bold`, `documents.both`, `documents.bothFirst`,
  `documents.bothTitle`, `documents.bothTitles`, `documents.brief`, `documents.briefText`,
  `documents.briefTitle`, `documents.bringBack`, `documents.broughtBack`, `documents.bullets`,
  `documents.cancel`, `documents.changesFrom`, `documents.checklist`, `documents.chosen`,
  `documents.clashAbout`, `documents.clashKeep`, `documents.clashNear`, `documents.clashOf`,
  `documents.clashTitle`, `documents.code`, `documents.codeBlock`, `documents.copyLink`,
  `documents.copyMarkdown`, `documents.copyThem`, `documents.create`, `documents.createTitle`,
  `documents.createUntitled`, `documents.decision`, `documents.decisionText`,
  `documents.decisionTitle`, `documents.deleteAbout`, `documents.deleteAsk`,
  `documents.deleteDocument`, `documents.deleteMenu`, `documents.deleteNamed`,
  `documents.deleteNamedMenu`, `documents.discard`, `documents.discardThem`,
  `documents.documentField`, `documents.download`, `documents.draftBack`, `documents.draftLeft`,
  `documents.edit`, `documents.editFirst`, `documents.editingNow`, `documents.editingToo`,
  `documents.editorsAdd`, `documents.emptyAbout`, `documents.emptyTitle`, `documents.formatting`,
  `documents.goHome`, `documents.gone`, `documents.hadDraft`, `documents.hasItOpen`,
  `documents.headingTool`, `documents.headings`, `documents.hereEditing`, `documents.history`,
  `documents.historyAbout`, `documents.howAppended`, `documents.howEdited`, `documents.howMade`,
  `documents.howMerged`, `documents.howRenamed`, `documents.howRenamedFrom`,
  `documents.howRestored`, `documents.howSaved`, `documents.howShown`, `documents.howWrote`,
  `documents.indent`, `documents.intro`, `documents.introOrg`, `documents.isEditing`,
  `documents.italic`, `documents.itsSpace`, `documents.keepIt`, `documents.keepMine`,
  `documents.keepMineAbout`, `documents.linesChanged`, `documents.link`, `documents.linkCopied`,
  `documents.linkKeys`, `documents.madeBy`, `documents.makingIt`, `documents.meeting`,
  `documents.meetingText`, `documents.mergeByHand`, `documents.mergeByHandAbout`,
  `documents.merged`, `documents.mergedWith`, `documents.more`, `documents.nameLater`,
  `documents.newDocument`, `documents.newIn`, `documents.newMenu`, `documents.newName`,
  `documents.newTitle`, `documents.noClashes`, `documents.noMatch`, `documents.noSuch`,
  `documents.noTextChanges`, `documents.notHere`, `documents.notHereAbout`, `documents.notSaved`,
  `documents.nothingToSave`, `documents.nothingYet`, `documents.now`, `documents.numbers`,
  `documents.onlyRead`, `documents.onlyTitles`, `documents.open`, `documents.orgDocuments`,
  `documents.outdent`, `documents.ownLines`, `documents.plainText`, `documents.plan`,
  `documents.planText`, `documents.planTitle`, `documents.preview`, `documents.putAside`,
  `documents.quote`, `documents.renameAbout`, `documents.renameAsk`, `documents.renameMenu`,
  `documents.renameNamed`, `documents.renameTo`, `documents.restoreAbout`, `documents.restoreAsk`,
  `documents.restoreIt`, `documents.restoreThis`, `documents.save`, `documents.saveKeys`,
  `documents.saveMerge`, `documents.saved`, `documents.savedByOther`, `documents.savedVersion`,
  `documents.savedWhile`, `documents.saving`, `documents.search`, `documents.searchAll`,
  `documents.searchCount`, `documents.settleNow`, `documents.settledOf`, `documents.shortcuts`,
  `documents.shortcutsNote`, `documents.show`, `documents.showOlder`, `documents.sinceVersion`,
  `documents.spaceArchived`, `documents.spaceDocuments`, `documents.split`, `documents.startFrom`,
  `documents.startWriting`, `documents.stepAdded`, `documents.stepAdding`, `documents.stepEdited`,
  `documents.stepEditing`, `documents.stepGone`, `documents.stepListed`, `documents.stepListedNone`,
  `documents.stepListing`, `documents.stepMade`, `documents.stepRead`, `documents.stepReading`,
  `documents.stepRewriting`, `documents.stepRewrote`, `documents.stepUnchanged`,
  `documents.stepUnfinished`, `documents.stepWriting`, `documents.strike`, `documents.tab`,
  `documents.tabAbout`, `documents.takeTheirs`, `documents.takeTheirsAbout`, `documents.takenOut`,
  `documents.theChanges`, `documents.theOrg`, `documents.theOrgHere`, `documents.theTitle`,
  `documents.theirTitle`, `documents.thisDocument`, `documents.thisMore`, `documents.thisSpace`,
  `documents.thisSpaceTitle`, `documents.title`, `documents.titleChanged`, `documents.titleKeep`,
  `documents.titleToo`, `documents.toChoose`, `documents.toSave`, `documents.tookTheirs`,
  `documents.tryAgain`, `documents.unchanged`, `documents.unsaved`, `documents.untitled`,
  `documents.useLines`, `documents.useTheirs`, `documents.useYours`, `documents.version`,
  `documents.versionGone`, `documents.versions`, `documents.versionsList`, `documents.viewOnly`,
  `documents.wasEmpty`, `documents.whatChanged`, `documents.whatTheyChanged`,
  `documents.whatWhoChanged`, `documents.whatYouChanged`, `documents.whichChanges`,
  `documents.whoFor`, `documents.whose`, `documents.whoseChanges`, `documents.willClash`,
  `documents.willMerge`, `documents.wordsCount`, `documents.write`, `documents.writeIt`,
  `documents.you`, `documents.youStart`, `documents.yourChanges`, `documents.yourOwn`,
  `documents.yourTitle`, `documents.yours`, `documents.yoursTheirs`, `workflows.aboutHint`,
  `workflows.add`, `workflows.addAbout`, `workflows.addCard`, `workflows.addCardDescription`,
  `workflows.addCardTo`, `workflows.addColumn`, `workflows.addDescription`, `workflows.addField`,
  `workflows.addLabels`, `workflows.addOption`, `workflows.addThisColumn`, `workflows.addTo`,
  `workflows.added`, `workflows.addedColumn`, `workflows.addingCard`, `workflows.agentHint`,
  `workflows.agents`, `workflows.allSpaces`, `workflows.andYou`, `workflows.archive`,
  `workflows.archived`, `workflows.archivedAbout`, `workflows.archivedCount`, `workflows.asTheir`,
  `workflows.board`, `workflows.bringBack`, `workflows.cancel`, `workflows.card`,
  `workflows.cardDescription`, `workflows.cardMore`, `workflows.cardTitle`, `workflows.cards`,
  `workflows.cardsCount`, `workflows.cardsMany`, `workflows.cardsOf`, `workflows.cardsOfAny`,
  `workflows.cardsPart`, `workflows.cardsShown`, `workflows.changeLabels`, `workflows.changedBy`,
  `workflows.changingCard`, `workflows.changingWorkflow`, `workflows.checkbox`, `workflows.choice`,
  `workflows.clear`, `workflows.clearDue`, `workflows.clearValue`, `workflows.close`,
  `workflows.column`, `workflows.columnName`, `workflows.columnSaid`, `workflows.copyLink`,
  `workflows.create`, `workflows.createCard`, `workflows.createsIt`, `workflows.date`,
  `workflows.deleteAbout`, `workflows.deleteAsk`, `workflows.deleteCard`, `workflows.deleteCardAsk`,
  `workflows.deleteCards`, `workflows.deleteGone`, `workflows.deleteMenu`, `workflows.deleteNamed`,
  `workflows.deleteNone`, `workflows.deleteOthers`, `workflows.deleteWorkflow`,
  `workflows.described`, `workflows.description`, `workflows.descriptionHint`, `workflows.dismiss`,
  `workflows.doneCount`, `workflows.down`, `workflows.due`, `workflows.dueDate`, `workflows.dueIn`,
  `workflows.dueToday`, `workflows.editDescription`, `workflows.editorsMake`,
  `workflows.emptyAbout`, `workflows.emptyTitle`, `workflows.failed`, `workflows.fieldHolds`,
  `workflows.fieldMany`, `workflows.fieldName`, `workflows.fieldNamePlaceholder`,
  `workflows.fieldNumber`, `workflows.fieldRequired`, `workflows.fieldRequiredFirst`,
  `workflows.fields`, `workflows.fieldsAbout`, `workflows.filterBoard`, `workflows.filterCards`,
  `workflows.filterWords`, `workflows.findCard`, `workflows.findCardFor`, `workflows.findColumn`,
  `workflows.findHere`, `workflows.findLabel`, `workflows.findOrMake`, `workflows.findSomeone`,
  `workflows.findSpace`, `workflows.fold`, `workflows.foundNone`, `workflows.goBottom`,
  `workflows.goHome`, `workflows.goTop`, `workflows.howItWorks`, `workflows.inUse`,
  `workflows.inUseConfirm`, `workflows.inUseKeep`, `workflows.intro`, `workflows.isArchived`,
  `workflows.keysAbout`, `workflows.label`, `workflows.labels`, `workflows.left`, `workflows.link`,
  `workflows.linkedFrom`, `workflows.lookedAt`, `workflows.lookedAtMany`,
  `workflows.lookingAtWorkflows`, `workflows.madeBy`, `workflows.madeWorkflow`,
  `workflows.makeLabel`, `workflows.makeNamed`, `workflows.makeOne`, `workflows.makeWorkflow`,
  `workflows.makingWorkflow`, `workflows.more`, `workflows.moreSpaces`, `workflows.moveAndRemove`,
  `workflows.moveDown`, `workflows.moveTitle`, `workflows.moveTo`, `workflows.moveUp`,
  `workflows.moved`, `workflows.movingCard`, `workflows.myWorkflow`, `workflows.nameNeeded`,
  `workflows.needed`, `workflows.newCard`, `workflows.newCardHere`, `workflows.newCardIn`,
  `workflows.newColumnName`, `workflows.newSeenAbout`, `workflows.newWorkflow`,
  `workflows.newWorkflowIn`, `workflows.newWorkflowMenu`, `workflows.no`, `workflows.noAnswer`,
  `workflows.noCards`, `workflows.noCardsYet`, `workflows.noDescription`, `workflows.noFields`,
  `workflows.noMatches`, `workflows.noSuch`, `workflows.noValue`, `workflows.nobody`,
  `workflows.nobodyCalled`, `workflows.notHere`, `workflows.notHereAbout`, `workflows.notLink`,
  `workflows.notNumber`, `workflows.nothingToPreview`, `workflows.number`, `workflows.oldChoice`,
  `workflows.open`, `workflows.openLink`, `workflows.openPage`, `workflows.optionNeeded`,
  `workflows.optionNumber`, `workflows.options`, `workflows.org`, `workflows.orgWorkflows`,
  `workflows.outcome`, `workflows.overdue`, `workflows.overdueBy`, `workflows.ownedBy`,
  `workflows.owner`, `workflows.ownerLeft`, `workflows.owners`, `workflows.people`,
  `workflows.pickedUp`, `workflows.preview`, `workflows.quickKeys`, `workflows.readWorkflow`,
  `workflows.readingWorkflow`, `workflows.removeCards`, `workflows.removeColumn`,
  `workflows.removeColumnMenu`, `workflows.removeNamed`, `workflows.rename`, `workflows.restore`,
  `workflows.right`, `workflows.save`, `workflows.saves`, `workflows.savesMarkdown`,
  `workflows.seenBy`, `workflows.setup`, `workflows.setupColumns`, `workflows.setupColumnsAbout`,
  `workflows.setupColumnsShared`, `workflows.setupDelete`, `workflows.setupDeleteAbout`,
  `workflows.setupDeleteButton`, `workflows.setupOthers`, `workflows.setupRead`,
  `workflows.setupSeen`, `workflows.setupSeenAbout`, `workflows.show`, `workflows.showOlder`,
  `workflows.shownOf`, `workflows.space`, `workflows.spaceWorkflow`, `workflows.spaceWorkflows`,
  `workflows.spaces`, `workflows.stageBacklog`, `workflows.stageBlocked`, `workflows.stageDoing`,
  `workflows.stageDone`, `workflows.stageOf`, `workflows.stageReview`, `workflows.stageTodo`,
  `workflows.startsWith`, `workflows.tab`, `workflows.tabAbout`, `workflows.takeIt`,
  `workflows.takeOff`, `workflows.takenOff`, `workflows.takenOffAbout`, `workflows.teachAgents`,
  `workflows.teachOutcome`, `workflows.teachOutcomeAbout`, `workflows.teachOwner`,
  `workflows.teachOwnerAbout`, `workflows.text`, `workflows.theApp`, `workflows.theOrg`,
  `workflows.thisField`, `workflows.thisOption`, `workflows.thisSpace`, `workflows.thisSpaceTitle`,
  `workflows.thisWorkflow`, `workflows.title`, `workflows.titleIn`, `workflows.toBottom`,
  `workflows.toTop`, `workflows.today`, `workflows.tomorrow`, `workflows.typeLabel`,
  `workflows.typeName`, `workflows.typeTitle`, `workflows.unseenCard`, `workflows.unseenCards`,
  `workflows.unseenWorkflow`, `workflows.up`, `workflows.wasDue`, `workflows.watch`,
  `workflows.watchAbout`, `workflows.watchNone`, `workflows.watching`, `workflows.whereCards`,
  `workflows.whereItIs`, `workflows.whichWorkflow`, `workflows.whose`, `workflows.whoseAll`,
  `workflows.whoseFirst`, `workflows.whoseNone`, `workflows.workflowExample`,
  `workflows.workflowFor`, `workflows.workflowForHint`, `workflows.workflowName`,
  `workflows.workingOnWorkflow`, `workflows.write`, `workflows.writeOrPreview`, `workflows.yes`,
  `workflows.yesterday`, `workflows.you`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/work@1.0.0-rc.134`, for `pairz` `1.0.0-rc.134`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
