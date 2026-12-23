/**
 * Boards' words: what its front end says, by key (`boards.<key>`), each the app's to change
 * with a `words` resource; listed with their English in the package's WORDS.md.
 */
import { defineWords } from "pairz/web/words";

export const PHRASES = {
  // Its tab, on a space's page
  tab: "Board",
};

export const say = defineWords("boards", PHRASES);
