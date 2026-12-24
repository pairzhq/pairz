/**
 * Characters nobody sees in a text from outside: ones with no width, ones
 * that turn the writing's direction around, tags. A model reads what they
 * say, and whoever approves it doesn't, so they're shown where they are.
 */

/**
 * Joins and widths emoji and some scripts are written with, which are no trick beside a letter of
 * theirs or a picture. Those of Europe and East Asia are written without: between two of their
 * letters one only hides something.
 */
const JOINED =
  /(?<=[\p{L}\p{M}\p{Extended_Pictographic}\u{1f3fb}-\u{1f3ff}\ufe0f])[\u200c\u200d](?![\p{sc=Latn}\p{sc=Grek}\p{sc=Cyrl}\p{sc=Hani}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}])(?=[\p{L}\p{M}\p{Extended_Pictographic}])/gu;

// Controls, halves of characters, soft hyphens, blanks with no width, directions, fillers, tags, the one
// KEPT is, and selectors after what has none.
const HIDDEN =
  // deno-lint-ignore no-control-regex
  /[\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\u{1bca0}-\u{1bca3}\u{1d173}-\u{1d17a}\u{e0000}-\u{e0fff}\u{f0000}]|(?<![\p{Extended_Pictographic}#*0-9])[\ufe00-\ufe0f]/gu;

const named = (character: string) =>
  `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;

/** Stands for a join that's kept, while the rest is marked: one in the text itself is marked first. */
const KEPT = "\u{f0000}";

/** Each hidden character there is, and how often: `{ "U+202E": 2 }`. */
export function hiddenIn(text: string): Record<string, number> {
  const found: Record<string, number> = {};
  // One at the start of a file only says how it's written.
  for (const [one] of text.replace(/^\ufeff/, "").replace(JOINED, "").matchAll(HIDDEN)) {
    found[named(one)] = (found[named(one)] ?? 0) + 1;
  }
  return found;
}

/** Whether there's any. */
export const hides = (text: string): boolean => Object.keys(hiddenIn(text)).length > 0;

const marked = (character: string) => `\u27e6${named(character)}\u27e7`;

/** A text with what's hidden in it in sight: `Pay\u27e6U+200B\u27e7 me`. */
export const inSight = (text: string): string =>
  text.replace(/^\ufeff/, "").replaceAll(KEPT, marked)
    .replace(JOINED, (one) => KEPT + (one === "\u200d" ? "+" : "-"))
    .replace(HIDDEN, (one) => one === KEPT ? one : marked(one))
    .replace(new RegExp(`${KEPT}([+-])`, "gu"), (_, one) => one === "+" ? "\u200d" : "\u200c");

/** A text without what can't be kept in one: controls, and halves of a character. */
export const storable = (text: string): string =>
  // deno-lint-ignore no-control-regex
  text.replace(/[\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/gu, "");

/** Words for people (a title, a name): on one line, with nothing hidden, and at most this long. */
export function plainWords(text: unknown, most: number): string {
  if (typeof text !== "string") return "";
  const words = text.replace(/[\r\n\t\u2028\u2029]+/g, " ").replace(HIDDEN, "")
    .replace(/ {2,}/g, " ").trim();
  return words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words;
}
