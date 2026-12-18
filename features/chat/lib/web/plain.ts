/**
 * A message's text as one plain line, for a title or a preview (markdown's
 * marks left out), as words for someone who reads it plain (its lines
 * kept), a title cut short enough to name a step, and its first words.
 */

/** A message's text as one plain line: markdown's marks left out. */
export const plain = (text = ""): string =>
  text
    .replace(/```[^\n]*\n?([\s\S]*?)(?:```|$)/g, " $1 ")
    .replace(/`([^`\n]*)`/g, "$1")
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+)/gm, "")
    .replace(/\*\*|__|~~|\*/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A title short enough to say in a step's name ("Move “Plan the…” to…"). */
export const shortened = (title: string, most = 40): string =>
  title.length > most ? `${title.slice(0, most - 1).trimEnd()}…` : title;

/**
 * The first words of a text, as one plain line of up to `most` characters
 * (a thread called by the message it hangs from): cut after a whole word
 * when one ends past halfway, with "…".
 */
export function firstWords(text = "", most = 40): string {
  const line = plain(text);
  if (line.length <= most) return line;
  const cut = line.slice(0, most - 1);
  const word = cut.lastIndexOf(" ");
  return `${(word > most / 2 ? cut.slice(0, word) : cut).trimEnd()}…`;
}

/**
 * A message's text as words to send on to someone who reads it plain (a
 * contact, on a messaging app): markdown's marks left out, its lines and
 * paragraphs kept, a link as its words and where it goes.
 */
export const unmarked = (text = ""): string =>
  text
    .replace(/```[^\n]*\n?([\s\S]*?)(?:```|$)/g, "$1")
    .replace(/`([^`\n]*)`/g, "$1")
    .replace(
      /!?\[([^\]\n]*)\]\(([^)\s]*)\)/g,
      (_, words: string, href: string) => words && words !== href ? `${words} (${href})` : href,
    )
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]?)/gm, "")
    .replace(/^([ \t]*)[*+][ \t]+/gm, "$1- ")
    .replace(/\*\*|__|~~/g, "")
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?!\w)/gm, "$1$2")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
