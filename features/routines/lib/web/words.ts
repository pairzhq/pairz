// Routines' words: what its front end says (hosts/web/WORDS.md, `routines.*`).
import { defineWords } from "../../../../hosts/web/words.ts";

export const say = defineWords("routines", {
  // Its tab, on a space's page
  tab: "Routines",
  // When something happens, as a schedule
  kindEvent: "When something happens",
  onEvent: "When: {events}",
  onEventFiltered: "When: {events} (only those that match)",
  or: "{one}, or {other}",
  startsOn: "What starts it",
  startsOnNone: "Pick at least one.",
  startsOnHere: "Only what happens in this space does, whoever does it.",
  startsOnSeveral: "What happens in any of its spaces does, whoever does it: it runs there, once.",
  filter: "Only when",
  filterNote:
    "A filter on what happened, as JSON; empty, every one. {example} is a card entering a column.",
  filterWrong: "That filter isn't JSON: {why}",
  // What it does
  does: "What it does",
  doesAsk: "Ask an agent",
  doesTool: "Use a tool",
  doesRoutine: "Run another routine",
  toolLabel: "Tool",
  toolPick: "Pick the tool.",
  toolNote: "Called as you, with no agent. One that needs a yes waits for it.",
  toolNone: "None of this space's agents has a tool to use.",
  toolInput: "What it's given",
  toolInputNote: "As JSON. Its fields: {fields}.",
  toolInputNoFields: "As JSON.",
  toolInputWrong: "What it's given isn't JSON: {why}",
  routineLabel: "Routine",
  routinePick: "Pick the routine.",
  routineNone: "There's no other routine in this space.",
  fills: "{example} is filled in from what started it.",
  parts: "Fill in",
  formGone: "This routine was deleted.",
  // Whether a new one is on
  on: "On",
  onNote: "It runs from the next time that happens.",
  offNote: "Saved paused: it runs once it's resumed.",
  // Where it posts
  postCard: "One chat for each",
  postCardNote: "What starts it has a chat of its own, and its next runs go there.",
  postsCard: "In one chat for each that starts it, like “{name}”",
  postsRoutine: "Where the routine it runs posts",
  // Where it runs: a space, several, or all of them
  where: "Where",
  whereEach: "Once in each space that sees it, in a chat there.",
  whereShared: "Once for all of them, in the chat they share.",
  whereEvent: "Where what starts it is, once.",
  everySpace: "All spaces",
  newFor: "New routine in {place}",
  newForAll: "New routine for all spaces",
  orgIntro: "Routines that run in every space, and those of the spaces you're in. One made here " +
    "runs once in each space, new ones too.",
  orgNone: "One made here runs once in each space, new ones too, and its chats are there.",
  orgWho: "The org's owners and admins make routines for all spaces; yours go in a space.",
  runIn: "Run it now in",
  runEverywhere: "Every space it runs in",
  ranPlaces: "It's starting in {count} spaces, one after another.",
  // A routine's page
  uses: "Uses",
  runs: "Runs",
  runsGone: "a routine that's gone",
  waitsForEvent: "It runs when that happens.",
  pausedFor: "Paused {when}: {why}",
  changedYours:
    "{name} changed what it does, or where. It runs as you, without your Personal space or " +
    "your own apps until you say it's fine.",
  changedTheirs:
    "Someone else changed what it does, or where. It runs as {name}, without their Personal " +
    "space or their own apps until they say it's fine.",
  changedKeep: "It's fine",
  waiting: "Waiting on a yes",
  waitingNote: "Its tool needs someone's yes: the run goes on once they answer, in its chat.",
  // Its runs
  runRunning: "Running",
  runDone: "Done",
  runRefused: "Didn't go",
  runRefusedTimes: { one: "Didn't start, once", other: "Didn't start, {count} times" },
  startedBy: "started by: {event}",
  startedByRoutine: "started by another routine",
  runAgain: "Run again",
  ranTool: "Its tool ran.",
  ranRoutine: "The routine it runs started.",
  ranWaiting: "It waits for someone's yes, in its chat.",
  // In a list
  usesTool: "uses {tool}",
  runsRoutine: "runs another routine",
});
