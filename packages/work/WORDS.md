# @pairz/work's words

Every word work's web front ends show (workflows', column actions', documents'), by key, with its English. An
app changes any of them with a `words` resource (see Pairz's README, "Words"). `{name}` is a
blank; a phrase in braces `{one, other}` has plural forms, chosen by the `{count}` blank.
Every one of them is said in Brazilian Portuguese by `workPtBr` (features/work-pt-br).

Generated: `deno run -A packages/work/tests/words.ts`.


## columnActions

| Key | English |
|---|---|
| `columnActions.add` | Add an action |
| `columnActions.another` | Add another |
| `columnActions.as` | Runs as {name} |
| `columnActions.asks` | Asks {agent}: {text} |
| `columnActions.card` | About which card |
| `columnActions.cardAssignee` | Owner |
| `columnActions.cardDescription` | Description |
| `columnActions.cardDue` | Due date |
| `columnActions.cardIn` | {title} ({column}) |
| `columnActions.cardLabels` | Labels |
| `columnActions.cardTitle` | Title |
| `columnActions.change` | Change |
| `columnActions.count` | one: one action / other: {count} actions |
| `columnActions.done` | done |
| `columnActions.failed` | it didn't go |
| `columnActions.findCard` | Find a card |
| `columnActions.itsRuns` | Its runs |
| `columnActions.left` | {name} left this space, so it can't run: someone who manages it can take it over. |
| `columnActions.neverRan` | It hasn't run yet. |
| `columnActions.noCards` | There's no card in this workflow to run it about. |
| `columnActions.none` | Starts nothing. |
| `columnActions.noneFound` | No card has that |
| `columnActions.on` | On |
| `columnActions.onFor` | Whether “{name}” is on |
| `columnActions.openChat` | Open its chat |
| `columnActions.paused` | Paused: cards that enter start nothing. |
| `columnActions.pausedFor` | Paused: {why} |
| `columnActions.ran` | Last run {when}: {how} |
| `columnActions.running` | running |
| `columnActions.runNow` | Run now |
| `columnActions.runs` | Runs the routine “{name}” |
| `columnActions.runsGone` | Runs a routine that's gone |
| `columnActions.sent` | sent |
| `columnActions.started` | It started. |
| `columnActions.title` | When a card enters |
| `columnActions.uses` | Uses {tool} |
| `columnActions.waiting` | waiting on a yes |

## documents

| Key | English |
|---|---|
| `documents.aDocument` | a document |
| `documents.allSpaces` | All spaces |
| `documents.allVersions` | All versions |
| `documents.alsoHere` | Also here: {names} |
| `documents.and` | {first} and {last} |
| `documents.andOthers` | one: {names} and {count} other / other: {names} and {count} others |
| `documents.archived` | Archived |
| `documents.asItRead` | As it read |
| `documents.askAgent` | Or ask an agent in a chat here: “draft our launch plan as a document”. It shows up here, and you'll see each change it makes. |
| `documents.atMost` | At most {count} characters |
| `documents.atVersion` | {what} · version {version} |
| `documents.back` | Back |
| `documents.bold` | Bold |
| `documents.both` | Both |
| `documents.bothFirst` | Both, {who}'s first |
| `documents.bothTitle` | − {who}'s version {version} · + yours |
| `documents.bothTitles` | Titles: {who}'s {theirs}, yours {mine}. |
| `documents.brief` | A brief |
| `documents.briefText` | ## The problem    ## Who it's for    ## What good looks like    ## Constraints  -  |
| `documents.briefTitle` | Brief |
| `documents.bringBack` | Bring mine back |
| `documents.broughtBack` | Brought back version {from}, as version {version} |
| `documents.bullets` | Bulleted list |
| `documents.cancel` | Cancel |
| `documents.changesFrom` | Changes from version {version} |
| `documents.checklist` | Checklist |
| `documents.chosen` | Chosen |
| `documents.clashAbout` | You both changed the same lines, so nothing was saved yet. Your text is safe here: choose what to keep. |
| `documents.clashKeep` | Clash {n}: keep |
| `documents.clashNear` | after “{line}” |
| `documents.clashOf` | Clash {n} of {count} |
| `documents.clashTitle` | {who} saved version {version} while you were editing version {base} |
| `documents.code` | Code |
| `documents.codeBlock` | Code block |
| `documents.copyLink` | Copy link |
| `documents.copyMarkdown` | Copy its Markdown |
| `documents.copyThem` | Copy them |
| `documents.create` | Create “{title}” |
| `documents.createTitle` | Create |
| `documents.createUntitled` | Create an untitled document |
| `documents.decision` | A decision |
| `documents.decisionText` | ## Context  What's going on, and why we must choose.  ## Options  1.  2.   ## Decision    ## What follows from it  -  |
| `documents.decisionTitle` | Decision:  |
| `documents.deleteAbout` | one: It goes for everyone who sees it, with its {count} version. This can't be undone. / other: It goes for everyone who sees it, with its {count} versions. This can't be undone. |
| `documents.deleteAsk` | Delete “{title}”? |
| `documents.deleteDocument` | Delete document |
| `documents.deleteMenu` | Delete… |
| `documents.deleteNamed` | Delete “{title}” |
| `documents.deleteNamedMenu` | Delete “{title}”… |
| `documents.discard` | Discard unsaved changes |
| `documents.discardThem` | Discard them |
| `documents.documentField` | The document, in Markdown |
| `documents.download` | Download Markdown |
| `documents.draftBack` | Your unsaved changes from {time} are back, as you left them. |
| `documents.draftLeft` | one: “{title}”, {count} word: copy them before you go. / other: “{title}”, {count} words: copy them before you go. |
| `documents.edit` | Edit |
| `documents.editFirst` | Open it in the editor first |
| `documents.editingNow` | {names} editing |
| `documents.editingToo` | one: {names} is editing too / other: {names} are editing too |
| `documents.editorsAdd` | Editors of {space} add documents here, and so do its agents. |
| `documents.emptyAbout` | Documents hold the work itself: the plan, the draft, the decision. Everyone here, people and agents, reads and improves the same one, and every save is a version you can compare or bring back. |
| `documents.emptyTitle` | Write it down, together |
| `documents.formatting` | Formatting |
| `documents.goHome` | Go home |
| `documents.gone` | This document isn't here any more. |
| `documents.hadDraft` | You had unsaved changes in it |
| `documents.hasItOpen` | {name} has it open |
| `documents.headings` | Heading 1, 2, 3 |
| `documents.headingTool` | Heading (again for a smaller one) |
| `documents.hereEditing` | {name} (editing) |
| `documents.history` | History |
| `documents.historyAbout` | Every version, and what changed |
| `documents.howAppended` | Added to the end |
| `documents.howEdited` | Edited part of it |
| `documents.howMade` | Made it |
| `documents.howMerged` | Saved, merged over changes since version {version} |
| `documents.howRenamed` | Renamed it |
| `documents.howRenamedFrom` | Renamed from “{title}” |
| `documents.howRestored` | Brought back version {version} |
| `documents.howSaved` | Saved |
| `documents.howShown` | How it shows |
| `documents.howWrote` | Rewrote it |
| `documents.indent` | Indent a list item |
| `documents.intro` | The work itself, written down: people and agents here read and improve the same documents, and every save is a version. |
| `documents.introOrg` | The org's documents: what all spaces see, and what the spaces you're in do. |
| `documents.isEditing` | {name} is editing |
| `documents.italic` | Italic |
| `documents.itsSpace` | its space |
| `documents.keepIt` | Keep it |
| `documents.keepMine` | Keep mine |
| `documents.keepMineAbout` | Save yours as version {version}, over {who}'s. Theirs stays in History. |
| `documents.linesChanged` | {added} lines added, {removed} removed |
| `documents.link` | Link |
| `documents.linkCopied` | Link copied |
| `documents.linkKeys` | Link (words selected) |
| `documents.madeBy` | Made by {who} {time} |
| `documents.makingIt` | Making it… |
| `documents.meeting` | Meeting notes |
| `documents.meetingText` | **When:**  **Who:**   ## Agenda  -   ## Notes    ## Decisions  -   ## Next steps  - [ ]  |
| `documents.mergeByHand` | Merge by hand |
| `documents.mergeByHandAbout` | Go through each place you both changed and choose. The rest is merged already. |
| `documents.merged` | Merged |
| `documents.mergedWith` | Merged with {who}'s changes · version {version} |
| `documents.more` | {title}: more |
| `documents.nameLater` | Or name it later |
| `documents.newDocument` | New document |
| `documents.newIn` | New document in {space} |
| `documents.newMenu` | New document… |
| `documents.newName` | Its title (or name it later) |
| `documents.newTitle` | Its new title |
| `documents.noClashes` | No lines clash any more |
| `documents.noMatch` | No documents match “{search}”. |
| `documents.noSuch` | No such document |
| `documents.noTextChanges` | No changes to the text. |
| `documents.notHere` | This document isn't here |
| `documents.notHereAbout` | It may have been deleted, or you can't see it. |
| `documents.nothingToSave` | Nothing new to save |
| `documents.nothingYet` | Nothing written yet. |
| `documents.notSaved` | Couldn't save: {why} |
| `documents.now` | Now |
| `documents.numbers` | Numbered list |
| `documents.onlyRead` | You can read this. Editors of a space that sees it can change it. |
| `documents.onlyTitles` | The texts are the same: only the titles differ. |
| `documents.open` | Open |
| `documents.orgDocuments` | The org's documents |
| `documents.outdent` | Outdent it |
| `documents.ownLines` | The lines to keep here |
| `documents.plainText` | Plain text |
| `documents.plan` | A plan |
| `documents.planText` | ## Goal  What we're after, and how we'll know we got there.  ## Steps  - [ ]   ## Risks  -   ## Open questions  -  |
| `documents.planTitle` | Plan |
| `documents.preview` | Preview |
| `documents.putAside` | Your changes are put aside. |
| `documents.quote` | Quote |
| `documents.renameAbout` | A new title is a new version: everyone here sees it, and History keeps the old one. |
| `documents.renameAsk` | Rename “{title}” |
| `documents.renameMenu` | Rename… |
| `documents.renameNamed` | Rename “{title}”… |
| `documents.renameTo` | Rename to “{title}” |
| `documents.restoreAbout` | It becomes version {version}, for everyone who sees it. Nothing is lost: every version stays in History. |
| `documents.restoreAsk` | Bring back version {version}? |
| `documents.restoreIt` | Restore it |
| `documents.restoreThis` | Restore this version |
| `documents.save` | Save |
| `documents.saved` | Saved |
| `documents.savedByOther` | {who} saved version {version} |
| `documents.savedVersion` | Saved version {version} |
| `documents.savedWhile` | {who} saved version {version} while you were writing. |
| `documents.saveKeys` | Save a version {keys} |
| `documents.saveMerge` | Save the merge as version {version} |
| `documents.saving` | Saving… |
| `documents.search` | Search documents |
| `documents.searchAll` | Search every document |
| `documents.searchCount` | one: Search {count} document / other: Search {count} documents |
| `documents.settledOf` | {done} of {count} settled |
| `documents.settleNow` | Settle it now |
| `documents.shortcuts` | Keyboard shortcuts |
| `documents.shortcutsNote` | Enter goes on with a list. Pasting a link over selected words links them. |
| `documents.show` | Show |
| `documents.showOlder` | Show older |
| `documents.sinceVersion` | Since version {version}, which you started from. |
| `documents.spaceArchived` | {space} is archived: what's in it reads as it is. |
| `documents.spaceDocuments` | {space}'s documents |
| `documents.split` | Split |
| `documents.startFrom` | Or start from |
| `documents.startWriting` | Start writing. Markdown works: # a heading, - a list, **bold**, [a link](https://…) |
| `documents.stepAdded` | Added to it |
| `documents.stepAdding` | Adding to {title}… |
| `documents.stepEdited` | Edited it |
| `documents.stepEditing` | Editing {title}… |
| `documents.stepGone` | · since deleted, or not shown to you |
| `documents.stepListed` | Looked at this space's documents ({count}) |
| `documents.stepListedNone` | Looked for documents here: there are none yet |
| `documents.stepListing` | Looking at this space's documents… |
| `documents.stepMade` | Made it |
| `documents.stepRead` | Read {title} · version {version} |
| `documents.stepReading` | Reading {title}… |
| `documents.stepRewriting` | Rewriting {title}… |
| `documents.stepRewrote` | Rewrote it |
| `documents.stepUnchanged` | No changes |
| `documents.stepUnfinished` | It didn't finish. |
| `documents.stepWriting` | Writing {title}… |
| `documents.strike` | Strikethrough |
| `documents.tab` | Documents |
| `documents.tabAbout` | Plans, drafts and decisions |
| `documents.takenOut` | (nothing: these lines were taken out) |
| `documents.takeTheirs` | Take theirs |
| `documents.takeTheirsAbout` | Load {who}'s version {version}. Yours is put aside, to bring back if you change your mind. |
| `documents.theChanges` | The changes |
| `documents.theirTitle` | {who}'s: “{title}” |
| `documents.theOrg` | The org |
| `documents.theOrgHere` | the org |
| `documents.theTitle` | The title |
| `documents.thisDocument` | This document |
| `documents.thisMore` | This document: more |
| `documents.thisSpace` | this space |
| `documents.thisSpaceTitle` | This space |
| `documents.title` | Title |
| `documents.titleChanged` | Title: “{from}” → {to} |
| `documents.titleKeep` | The title: keep |
| `documents.titleToo` |  · the title too |
| `documents.toChoose` | To choose |
| `documents.tookTheirs` | Took {who}'s version {version} |
| `documents.toSave` | · {keys} to save |
| `documents.tryAgain` | Try again |
| `documents.unchanged` | one: ⋯ {count} unchanged line / other: ⋯ {count} unchanged lines |
| `documents.unsaved` | Unsaved changes |
| `documents.untitled` | Untitled |
| `documents.useLines` | Use these lines |
| `documents.useTheirs` | Use {who}'s |
| `documents.useYours` | Use yours |
| `documents.version` | Version {version} |
| `documents.versionGone` | This version isn't here any more. |
| `documents.versions` | one: {count} version / other: {count} versions |
| `documents.versionsList` | Versions, newest first |
| `documents.viewOnly` | View only |
| `documents.wasEmpty` | It was empty. |
| `documents.whatChanged` | What they changed |
| `documents.whatTheyChanged` | What {who} changed since version {version} |
| `documents.whatWhoChanged` | What {who} changed |
| `documents.whatYouChanged` | What you changed since version {version} |
| `documents.whichChanges` | Which changes |
| `documents.whoFor` | {who} for {whom} |
| `documents.whose` | {who}'s |
| `documents.whoseChanges` | {who}'s changes |
| `documents.willClash` | Some of the same lines changed: saving will ask you which to keep. |
| `documents.willMerge` | None of the same lines: saving keeps both. |
| `documents.wordsCount` | one: {count} word / other: {count} words |
| `documents.write` | Write |
| `documents.writeIt` | Write it… |
| `documents.you` | you |
| `documents.yourChanges` | Your changes |
| `documents.yourOwn` | Your own |
| `documents.yours` | Yours |
| `documents.yoursTheirs` | Yours against theirs |
| `documents.yourTitle` | Yours: “{title}” |
| `documents.youStart` | You |

## workflows

| Key | English |
|---|---|
| `workflows.aboutHint` | What this workflow is for, and what done looks like |
| `workflows.add` | Add |
| `workflows.addAbout` | Add a description: what this workflow is for |
| `workflows.addCard` | Add a card |
| `workflows.addCardDescription` | Add a description: the outcome, how we'll know it's done, any blocker… |
| `workflows.addCardTo` | Add a card to {column} |
| `workflows.addColumn` | Add a column |
| `workflows.addDescription` | Add a description |
| `workflows.added` | Added “{title}” to {column}. |
| `workflows.addedColumn` | Added the column {name}. |
| `workflows.addField` | Add a field |
| `workflows.addingCard` | Adding a card… |
| `workflows.addLabels` | Add labels |
| `workflows.addOption` | Add an option |
| `workflows.addThisColumn` | Add column |
| `workflows.addTo` | Add it to |
| `workflows.agentHint` | Agents read workflows too: ask one to set it up, or to move a card for you. |
| `workflows.agents` | Agents |
| `workflows.allSpaces` | All spaces |
| `workflows.andYou` | {name} (you) |
| `workflows.archive` | Archive |
| `workflows.archived` | Archived |
| `workflows.archivedAbout` | It's kept apart from the workflows in use; its cards still change. |
| `workflows.archivedCount` | Archived ({count}) |
| `workflows.asTheir` | as its {field} |
| `workflows.board` | Board |
| `workflows.bringBack` | Bring back {name} |
| `workflows.cancel` | Cancel |
| `workflows.card` | Card |
| `workflows.cardDescription` | The card's description |
| `workflows.cardMore` | This card: more |
| `workflows.cards` | Cards |
| `workflows.cardsCount` | one: {count} card / other: {count} cards |
| `workflows.cardsMany` | {count} cards |
| `workflows.cardsOf` | Which workflow's cards it points to |
| `workflows.cardsOfAny` | Cards of any workflow |
| `workflows.cardsPart` | {shown} of {count} cards |
| `workflows.cardsShown` | {shown} of {cards} |
| `workflows.cardTitle` | The card's title |
| `workflows.changedBy` | changed by {who} {time} |
| `workflows.changeLabels` | Change labels |
| `workflows.changingCard` | Changing a card… |
| `workflows.changingWorkflow` | Changing the workflow… |
| `workflows.checkbox` | Checkbox |
| `workflows.choice` | Choice |
| `workflows.clear` | Clear |
| `workflows.clearDue` | Clear the due date |
| `workflows.clearValue` | Clear {name} |
| `workflows.close` | Close |
| `workflows.column` | Column |
| `workflows.columnName` | The column's name |
| `workflows.columnSaid` | {column}: {cards} |
| `workflows.copyLink` | Copy link |
| `workflows.create` | Create |
| `workflows.createCard` | Create card |
| `workflows.createsIt` | {keys} creates it |
| `workflows.date` | Date |
| `workflows.deleteAbout` | Its cards go with it, for everyone who sees it. It can't be brought back. |
| `workflows.deleteAsk` | Delete “{name}”? |
| `workflows.deleteCard` | Delete card… |
| `workflows.deleteCardAsk` | Delete “{title}”? It can't be brought back. |
| `workflows.deleteCards` | Its cards ({count}) go with it, for everyone who sees it. |
| `workflows.deleteGone` | It can't be brought back. Conversations that mention it keep what they said. |
| `workflows.deleteMenu` | Delete {name}… |
| `workflows.deleteNamed` | Delete {name} |
| `workflows.deleteNone` | It has no cards. |
| `workflows.deleteOthers` | Every card in it goes with it: the {count} you see here, and other spaces'. |
| `workflows.deleteWorkflow` | Delete workflow |
| `workflows.described` | Has a description |
| `workflows.description` | Description |
| `workflows.descriptionHint` | What's the outcome? How will we know it's done? What blocks it? (Markdown) |
| `workflows.dismiss` | Dismiss |
| `workflows.doneCount` | {count} done |
| `workflows.down` | Move down |
| `workflows.due` | Due |
| `workflows.dueDate` | Due date |
| `workflows.dueIn` | one: Due in {count} day / other: Due in {count} days |
| `workflows.dueToday` | Due today |
| `workflows.editDescription` | Edit the description |
| `workflows.editorsMake` | Editors of {space} make workflows here. |
| `workflows.emptyAbout` | Columns that cards go through: one real outcome per card, with its owner, an honest column, and any blocker. Agents here read it before they act and move cards as the work moves. |
| `workflows.emptyTitle` | Keep the work in a workflow |
| `workflows.failed` | That didn't work |
| `workflows.fieldHolds` | What it holds |
| `workflows.fieldMany` | Several cards |
| `workflows.fieldName` | Its name |
| `workflows.fieldNamePlaceholder` | Pages |
| `workflows.fieldNumber` | Field {n} |
| `workflows.fieldRequired` | Needed before a card leaves {column} |
| `workflows.fieldRequiredFirst` | Needed before a card leaves the first column |
| `workflows.fields` | Fields |
| `workflows.fieldsAbout` | What each card here says, besides its title, owner, labels and due date. The first two a card has show on the board. |
| `workflows.filterBoard` | Filter the board |
| `workflows.filterCards` | Filter cards |
| `workflows.filterWords` | Filter cards by words |
| `workflows.findCard` | Find a card |
| `workflows.findCardFor` | A card for {name} |
| `workflows.findColumn` | Find a column |
| `workflows.findHere` | Find someone here |
| `workflows.findLabel` | Find a label |
| `workflows.findOrMake` | Find or make a label |
| `workflows.findSomeone` | Find someone |
| `workflows.findSpace` | Find a space |
| `workflows.fold` | Fold {name} |
| `workflows.foundNone` | No card's title has that. |
| `workflows.goBottom` | They go to the bottom, in the order they're in. |
| `workflows.goHome` | Go home |
| `workflows.goTop` | They go to the top, in the order they're in. |
| `workflows.howItWorks` | How a workflow works |
| `workflows.intro` | Where the work in {space} stands: one real outcome per card, with its owner and an honest column. Agents read and keep these too. |
| `workflows.inUse` | Take it off anyway? |
| `workflows.inUseConfirm` | Take it off |
| `workflows.inUseKeep` | Keep it |
| `workflows.isArchived` | This workflow is archived |
| `workflows.keysAbout` | Enter opens it. Space picks it up to move it with the arrow keys. |
| `workflows.label` | Label |
| `workflows.labels` | Labels |
| `workflows.left` | Move left |
| `workflows.link` | Link |
| `workflows.linkedFrom` | Linked from |
| `workflows.lookedAt` | Looked at the workflow |
| `workflows.lookedAtMany` | Looked at {count} workflows |
| `workflows.lookingAtWorkflows` | Looking at the workflows… |
| `workflows.madeBy` | Made by {who} {time} |
| `workflows.madeWorkflow` | Made a workflow |
| `workflows.makeLabel` | Make “{name}” |
| `workflows.makeNamed` | Make the workflow “{name}” |
| `workflows.makeOne` | Make a workflow |
| `workflows.makeWorkflow` | Make the workflow |
| `workflows.makingWorkflow` | Making a workflow… |
| `workflows.more` | {name}: more |
| `workflows.moreSpaces` | one: one you can't see / other: {count} you can't see |
| `workflows.moveAndRemove` | Move and remove |
| `workflows.moved` | Moved “{title}” to {column}. |
| `workflows.moveDown` | Move {name} down |
| `workflows.moveTitle` | Move “{title}” to… |
| `workflows.moveTo` | Move to… |
| `workflows.moveUp` | Move {name} up |
| `workflows.movingCard` | Moving a card… |
| `workflows.myWorkflow` | My workflow |
| `workflows.nameNeeded` | Give it a name. |
| `workflows.needed` | Needed before it leaves {column} |
| `workflows.newCard` | New card |
| `workflows.newCardHere` | New card in this workflow… |
| `workflows.newCardIn` | New card in {workflow} |
| `workflows.newColumnName` | The new column's name |
| `workflows.newSeenAbout` | Each has its own cards in it. |
| `workflows.newWorkflow` | New workflow |
| `workflows.newWorkflowIn` | New workflow in {space} |
| `workflows.newWorkflowMenu` | New workflow… |
| `workflows.no` | No |
| `workflows.noAnswer` | The workflow didn't answer. |
| `workflows.nobody` | Nobody yet |
| `workflows.nobodyCalled` | Nobody here called “{name}”. |
| `workflows.noCards` | There are no other cards yet. |
| `workflows.noCardsYet` | No cards yet |
| `workflows.noDescription` | No description. |
| `workflows.noFields` | None. |
| `workflows.noMatches` | Nothing matches. |
| `workflows.noSuch` | No such workflow |
| `workflows.notHere` | No workflow here |
| `workflows.notHereAbout` | It may have been deleted, or it's in a space you're not in. |
| `workflows.nothingToPreview` | Nothing to preview yet. |
| `workflows.notLink` | A link starts with https:// or http://. |
| `workflows.notNumber` | That isn't a number. |
| `workflows.noValue` | None |
| `workflows.number` | Number |
| `workflows.oldChoice` | {name} (an old choice) |
| `workflows.open` | Open |
| `workflows.openLink` | Open {name} |
| `workflows.openPage` | Open its page |
| `workflows.optionNeeded` | Give it an option. |
| `workflows.optionNumber` | Option {n} |
| `workflows.options` | Its options |
| `workflows.org` | Org |
| `workflows.orgWorkflows` | The org's workflows |
| `workflows.outcome` | What's the outcome? |
| `workflows.overdue` | Overdue · {day} |
| `workflows.overdueBy` | one: {count} day overdue / other: {count} days overdue |
| `workflows.ownedBy` | Owned by {name}. |
| `workflows.owner` | Owner |
| `workflows.ownerLeft` | {name} is in none of the spaces this card is for now, so nobody owns it. |
| `workflows.owners` | Owners |
| `workflows.people` | People |
| `workflows.pickedUp` | Picked up “{title}”. Arrows move it, Space puts it down, Escape puts it back. |
| `workflows.preview` | Preview |
| `workflows.quickKeys` | {enter} adds · {esc} closes |
| `workflows.readingWorkflow` | Reading the workflow… |
| `workflows.readWorkflow` | Read the workflow |
| `workflows.removeCards` | Its cards ({count}) move to: |
| `workflows.removeColumn` | Remove column |
| `workflows.removeColumnMenu` | Remove column… |
| `workflows.removeNamed` | Remove “{name}” |
| `workflows.rename` | Rename |
| `workflows.restore` | Restore |
| `workflows.right` | Move right |
| `workflows.save` | Save |
| `workflows.saves` | {keys} saves |
| `workflows.savesMarkdown` | {keys} saves · Markdown works |
| `workflows.seenBy` | Seen by |
| `workflows.setup` | Setup |
| `workflows.setupColumns` | Columns |
| `workflows.setupColumnsAbout` | In order, each with the stage its cards are at, whatever its name: agents go by it. |
| `workflows.setupColumnsShared` | They're the same for every space that sees this workflow. |
| `workflows.setupDelete` | Delete |
| `workflows.setupDeleteAbout` | With every card in it, for everyone who sees it. It can't be brought back. |
| `workflows.setupDeleteButton` | Delete workflow… |
| `workflows.setupOthers` | Several spaces see this workflow, so only someone who may change things in each of them sets it up. |
| `workflows.setupRead` | You can read this, but only its space's editors set it up. |
| `workflows.setupSeen` | Seen by |
| `workflows.setupSeenAbout` | The spaces that use it, each with its own cards. One you take off stops seeing them, until you put it back. |
| `workflows.show` | Show {name} |
| `workflows.shownOf` | {shown} of {count} |
| `workflows.showOlder` | Show older |
| `workflows.space` | Space |
| `workflows.spaces` | Spaces |
| `workflows.spaceWorkflow` | {space} workflow |
| `workflows.spaceWorkflows` | {space}'s workflows |
| `workflows.stageBacklog` | Backlog |
| `workflows.stageBlocked` | Blocked |
| `workflows.stageDoing` | Doing |
| `workflows.stageDone` | Done |
| `workflows.stageOf` | The stage of {column} |
| `workflows.stageReview` | In review |
| `workflows.stageTodo` | To do |
| `workflows.startsWith` | It starts with Backlog, To do, Doing, Blocked, In review and Done; change them anytime. |
| `workflows.tab` | Workflows |
| `workflows.tabAbout` | Where the work stands |
| `workflows.takeIt` | Take it |
| `workflows.takenOff` | Taken off |
| `workflows.takenOffAbout` | Cards keep their values, which show again if you bring it back. |
| `workflows.takeOff` | Take off {name} |
| `workflows.teachAgents` | Read by agents too |
| `workflows.teachOutcome` | One outcome per card |
| `workflows.teachOutcomeAbout` | Something real that will be done, not a process step. |
| `workflows.teachOwner` | An owner, an honest column |
| `workflows.teachOwnerAbout` | A person or an agent; moved when the state changes. |
| `workflows.text` | Text |
| `workflows.theApp` | the app |
| `workflows.theOrg` | the org |
| `workflows.thisField` | this field |
| `workflows.thisOption` | this option |
| `workflows.thisSpace` | this space |
| `workflows.thisSpaceTitle` | This space |
| `workflows.thisWorkflow` | This workflow |
| `workflows.title` | Title |
| `workflows.titleIn` | “{title}” in {column} |
| `workflows.toBottom` | Move to the bottom |
| `workflows.today` | Today |
| `workflows.tomorrow` | Tomorrow |
| `workflows.toTop` | Move to the top |
| `workflows.typeLabel` | Type a label to make one. |
| `workflows.typeName` | Type the workflow's name |
| `workflows.typeTitle` | Type the card's title, then choose its column |
| `workflows.unseenCard` | A card you can't see |
| `workflows.unseenCards` | one: A card you can't see / other: {count} cards you can't see |
| `workflows.unseenWorkflow` | A workflow you can't see |
| `workflows.up` | Move up |
| `workflows.wasDue` | Was due {day} |
| `workflows.watch` | Who sees every card |
| `workflows.watchAbout` | Spaces that see every card here, whichever space it's for. |
| `workflows.watching` | one: Under way: one card so far. / other: Under way: {count} cards so far. |
| `workflows.watchNone` | No space |
| `workflows.whereCards` | Where its cards go |
| `workflows.whereItIs` | Where it is |
| `workflows.whichWorkflow` | Which workflow |
| `workflows.whose` | For |
| `workflows.whoseAll` | Every space here |
| `workflows.whoseFirst` | Say which space it's for. |
| `workflows.whoseNone` | Which space? |
| `workflows.workflowExample` | Launch plan |
| `workflows.workflowFor` | What the workflow is for |
| `workflows.workflowForHint` | What it's for, and what done looks like (optional) |
| `workflows.workflowName` | The workflow's name |
| `workflows.workingOnWorkflow` | Working on a workflow… |
| `workflows.write` | Write |
| `workflows.writeOrPreview` | Write or preview |
| `workflows.yes` | Yes |
| `workflows.yesterday` | yesterday |
| `workflows.you` | you |
