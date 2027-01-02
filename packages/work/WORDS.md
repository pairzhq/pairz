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
| `documents.tab` | Documents |

## workflows

| Key | English |
|---|---|
| `workflows.addField` | Add a field |
| `workflows.addingCard` | Adding a card… |
| `workflows.addOption` | Add an option |
| `workflows.asTheir` | as its {field} |
| `workflows.board` | Board |
| `workflows.bringBack` | Bring back {name} |
| `workflows.cancel` | Cancel |
| `workflows.card` | Card |
| `workflows.cards` | Cards |
| `workflows.cardsOf` | Which workflow's cards it points to |
| `workflows.cardsOfAny` | Cards of any workflow |
| `workflows.changingCard` | Changing a card… |
| `workflows.changingWorkflow` | Changing the workflow… |
| `workflows.checkbox` | Checkbox |
| `workflows.choice` | Choice |
| `workflows.clearValue` | Clear {name} |
| `workflows.close` | Close |
| `workflows.columnName` | The column's name |
| `workflows.date` | Date |
| `workflows.fieldHolds` | What it holds |
| `workflows.fieldMany` | Several cards |
| `workflows.fieldName` | Its name |
| `workflows.fieldNamePlaceholder` | Pages |
| `workflows.fieldNumber` | Field {n} |
| `workflows.fieldRequired` | Needed before a card leaves {column} |
| `workflows.fieldRequiredFirst` | Needed before a card leaves the first column |
| `workflows.fields` | Fields |
| `workflows.fieldsAbout` | What each card here says, besides its title, owner, labels and due date. The first two a card has show on the board. |
| `workflows.findCard` | Find a card |
| `workflows.findCardFor` | A card for {name} |
| `workflows.findSpace` | Find a space |
| `workflows.foundNone` | No card's title has that. |
| `workflows.inUse` | Take it off anyway? |
| `workflows.inUseConfirm` | Take it off |
| `workflows.inUseKeep` | Keep it |
| `workflows.link` | Link |
| `workflows.linkedFrom` | Linked from |
| `workflows.lookingAtWorkflows` | Looking at the workflows… |
| `workflows.makingWorkflow` | Making a workflow… |
| `workflows.moreSpaces` | one: one you can't see / other: {count} you can't see |
| `workflows.moveDown` | Move {name} down |
| `workflows.moveUp` | Move {name} up |
| `workflows.movingCard` | Moving a card… |
| `workflows.nameNeeded` | Give it a name. |
| `workflows.needed` | Needed before it leaves {column} |
| `workflows.newSeenAbout` | Each has its own cards in it. |
| `workflows.newWorkflow` | New workflow |
| `workflows.newWorkflowIn` | New workflow in {space} |
| `workflows.no` | No |
| `workflows.noCards` | There are no other cards yet. |
| `workflows.noFields` | None. |
| `workflows.notLink` | A link starts with https:// or http://. |
| `workflows.notNumber` | That isn't a number. |
| `workflows.noValue` | None |
| `workflows.number` | Number |
| `workflows.oldChoice` | {name} (an old choice) |
| `workflows.openLink` | Open {name} |
| `workflows.optionNeeded` | Give it an option. |
| `workflows.optionNumber` | Option {n} |
| `workflows.options` | Its options |
| `workflows.ownerLeft` | {name} is in none of the spaces this card is for now, so nobody owns it. |
| `workflows.readingWorkflow` | Reading the workflow… |
| `workflows.rename` | Rename |
| `workflows.save` | Save |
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
| `workflows.showOlder` | Show older |
| `workflows.space` | Space |
| `workflows.spaces` | Spaces |
| `workflows.stageBacklog` | Backlog |
| `workflows.stageBlocked` | Blocked |
| `workflows.stageDoing` | Doing |
| `workflows.stageDone` | Done |
| `workflows.stageOf` | The stage of {column} |
| `workflows.stageReview` | In review |
| `workflows.stageTodo` | To do |
| `workflows.tab` | Workflows |
| `workflows.takenOff` | Taken off |
| `workflows.takenOffAbout` | Cards keep their values, which show again if you bring it back. |
| `workflows.takeOff` | Take off {name} |
| `workflows.text` | Text |
| `workflows.thisField` | this field |
| `workflows.thisOption` | this option |
| `workflows.unseenCard` | A card you can't see |
| `workflows.unseenCards` | one: A card you can't see / other: {count} cards you can't see |
| `workflows.unseenWorkflow` | A workflow you can't see |
| `workflows.watch` | Who sees every card |
| `workflows.watchAbout` | Spaces that see every card here, whichever space it's for. |
| `workflows.watching` | one: Under way: one card so far. / other: Under way: {count} cards so far. |
| `workflows.watchNone` | No space |
| `workflows.whose` | For |
| `workflows.whoseAll` | Every space here |
| `workflows.whoseFirst` | Say which space it's for. |
| `workflows.whoseNone` | Which space? |
| `workflows.workingOnWorkflow` | Working on a workflow… |
| `workflows.yes` | Yes |
