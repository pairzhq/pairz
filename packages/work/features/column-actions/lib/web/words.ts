/**
 * Column actions' words: what its front end says, by key (`columnActions.<key>`), each the app's
 * to change with a `words` resource; listed with their English in the package's WORDS.md.
 */
import { defineWords } from "pairz/web/words";

export const PHRASES = {
  // Under a column in Setup, and by its mark on the board
  title: "When a card enters",
  count: { one: "one action", other: "{count} actions" },

  // What it does, with none yet
  none: "Starts nothing.",
  add: "Add an action",
  another: "Add another",

  // Each action: what it does
  asks: "Asks {agent}: {text}",
  uses: "Uses {tool}",
  runs: "Runs the routine “{name}”",
  runsGone: "Runs a routine that's gone",
  as: "Runs as {name}",
  on: "On",
  onFor: "Whether “{name}” is on",
  pausedFor: "Paused: {why}",
  paused: "Paused: cards that enter start nothing.",
  left: "{name} left this space, so it can't run: someone who manages it can take it over.",

  // How it went, and its page
  neverRan: "It hasn't run yet.",
  ran: "Last run {when}: {how}",
  sent: "sent",
  done: "done",
  running: "running",
  waiting: "waiting on a yes",
  failed: "it didn't go",
  itsRuns: "Its runs",
  change: "Change",

  // Now, about a card
  runNow: "Run now",
  card: "About which card",
  noCards: "There's no card in this workflow to run it about.",
  findCard: "Find a card",
  noneFound: "No card has that",
  cardIn: "{title} ({column})",
  started: "It started.",
  openChat: "Open its chat",

  // The card's parts, to fill in
  cardTitle: "Title",
  cardDescription: "Description",
  cardAssignee: "Owner",
  cardDue: "Due date",
  cardLabels: "Labels",
};

export const say = defineWords("columnActions", PHRASES);
