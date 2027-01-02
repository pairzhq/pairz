/**
 * Workflows' words: what its front end says, by key (`workflows.<key>`), each the app's to change
 * with a `words` resource; listed with their English in the package's WORDS.md.
 */
import { defineWords } from "pairz/web/words";

export const PHRASES = {
  // Its tab, on a space's page
  tab: "Workflows",

  // An agent's call to a workflow's tool, while it runs
  lookingAtWorkflows: "Looking at the workflows…",
  readingWorkflow: "Reading the workflow…",
  makingWorkflow: "Making a workflow…",
  changingWorkflow: "Changing the workflow…",
  addingCard: "Adding a card…",
  changingCard: "Changing a card…",
  movingCard: "Moving a card…",
  workingOnWorkflow: "Working on a workflow…",

  // A workflow's own fields: the form that sets them
  fields: "Fields",
  fieldsAbout: "What each card here says, besides its title, owner, labels and due date. " +
    "The first two a card has show on the board.",
  addField: "Add a field",
  fieldNumber: "Field {n}",
  fieldName: "Its name",
  fieldNamePlaceholder: "Pages",
  fieldHolds: "What it holds",
  text: "Text",
  number: "Number",
  date: "Date",
  choice: "Choice",
  checkbox: "Checkbox",
  link: "Link",
  card: "Card",
  cards: "Cards",
  cardsOf: "Which workflow's cards it points to",
  cardsOfAny: "Cards of any workflow",
  unseenWorkflow: "A workflow you can't see",
  fieldMany: "Several cards",
  noFields: "None.",
  fieldRequired: "Needed before a card leaves {column}",
  fieldRequiredFirst: "Needed before a card leaves the first column",
  options: "Its options",
  optionNumber: "Option {n}",
  addOption: "Add an option",
  takeOff: "Take off {name}",
  thisField: "this field",
  thisOption: "this option",
  moveUp: "Move {name} up",
  moveDown: "Move {name} down",
  takenOff: "Taken off",
  takenOffAbout: "Cards keep their values, which show again if you bring it back.",
  bringBack: "Bring back {name}",
  nameNeeded: "Give it a name.",
  optionNeeded: "Give it an option.",
  save: "Save",
  cancel: "Cancel",
  close: "Close",

  // Setup: the process, who sees it, and who sees every card
  board: "Board",
  setup: "Setup",
  setupRead: "You can read this, but only its space's editors set it up.",
  setupOthers: "Several spaces see this workflow, so only someone who may change things in each " +
    "of them sets it up.",
  setupColumns: "Columns",
  setupColumnsAbout:
    "In order, each with the stage its cards are at, whatever its name: agents see what's doing " +
    "or blocked by it. The same for every space that sees this workflow.",
  columnName: "The column's name",
  rename: "Rename",
  setupSeen: "Seen by",
  setupSeenAbout:
    "The spaces that use this workflow, each with its own cards. One you take off no longer sees " +
    "it; its cards stay as they are, and show again if you put it back.",
  watch: "Who sees every card",
  watchAbout: "Spaces that see every card here, whichever space it's for.",
  watchNone: "No space",
  watching: {
    one: "Under way: one card so far.",
    other: "Under way: {count} cards so far.",
  },
  moreSpaces: { one: "one you can't see", other: "{count} you can't see" },
  setupDelete: "Delete",
  setupDeleteAbout: "With every card in it, for everyone who sees it. It can't be brought back.",
  setupDeleteButton: "Delete workflow…",
  stageOf: "The stage of {column}",
  stageBacklog: "Backlog",
  stageTodo: "To do",
  stageDoing: "Doing",
  stageBlocked: "Blocked",
  stageReview: "In review",
  stageDone: "Done",

  // Whose a card is
  whose: "For",
  whoseAll: "Every space here",
  whoseNone: "Which space?",
  whoseFirst: "Say which space it's for.",
  whoseNobody: "You can't add cards to any of this workflow's spaces.",
  seenBy: "Seen by",
  space: "Space",
  spaces: "Spaces",
  findSpace: "Find a space",
  ownerLeft: "{name} is in none of the spaces this card is for now, so nobody owns it.",

  // Cards that point to others
  findCard: "Find a card",
  findCardFor: "A card for {name}",
  foundNone: "No card's title has that.",
  noCards: "There are no other cards yet.",
  unseenCard: "A card you can't see",
  unseenCards: { one: "A card you can't see", other: "{count} cards you can't see" },
  linkedFrom: "Linked from",
  asTheir: "as its {field}",

  // The org's workflows
  tabOrg: "Workflows every space's people can work in together, and each space's own.",

  // Under a finished column's latest cards
  showOlder: "Show older",

  // Taking off a column or a field that something uses
  inUse: "Take it off anyway?",
  inUseConfirm: "Take it off",
  inUseKeep: "Keep it",

  // A card's values
  needed: "Needed before it leaves {column}",
  noValue: "None",
  yes: "Yes",
  no: "No",
  oldChoice: "{name} (an old choice)",
  clearValue: "Clear {name}",
  openLink: "Open {name}",
  notNumber: "That isn't a number.",
  notLink: "A link starts with https:// or http://.",
};

export const say = defineWords("workflows", PHRASES);
