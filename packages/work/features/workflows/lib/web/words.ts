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
  fieldsMenu: "Fields…",
  fieldsOf: "The fields of {workflow}",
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

  // The stage of work a column stands for
  stageMenu: "Stage: {stage}…",
  stageOf: "What {column} stands for",
  stageAbout:
    "Its name is yours. Its stage says what its cards are to workflows and agents: they " +
    "see what's doing or blocked without opening the workflow.",
  stageBacklog: "Backlog",
  stageTodo: "To do",
  stageDoing: "Doing",
  stageBlocked: "Blocked",
  stageReview: "In review",
  stageDone: "Done",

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
