/** A message's words as they're said aloud (the `voice.message` View, views/voice.message.ts). */

/** One word, as said: no Markdown marks, a link's words, a web address's site. */
function word(w: string): string {
  const site = /^<?(?:https?:\/\/)(?:www\.)?([^/\s<>]+)[^\s<>]*>?([.,;:!?)]*)$/i.exec(w);
  if (site) return site[1] + site[2];
  return w
    // A link's address: `[words](https://…)` says its words.
    .replace(/\]\([^)\s]*\)/g, "")
    .replace(/^!?\[/, "")
    .replace(/[*`~]+/g, "")
    .replace(/^_+|_+(?=[.,;:!?)]*$)/g, "")
    .replace(/\p{Extended_Pictographic}️?/gu, "");
}

/** Markdown, as it's said aloud (see above). */
export function spoken(markdown: string): string {
  const lines = markdown.split("\n").map((line) =>
    line
      // Headings, quotes, bullets and rules: their words only.
      .replace(/^\s{0,3}(?:#{1,6}|>+|[-*+•])\s+/, "")
      .replace(/^\s*(?:[-*_]\s*){3,}$/, "")
      .split(/(\s+)/).map((part) => /\s/.test(part) ? " " : word(part)).join("")
      // A space stays once it's there (it may have been said): a word gone leaves its space.
      .replace(/ {2,}/g, " ").trimStart()
  );
  let said = "";
  for (const [i, line] of lines.entries()) {
    const last = i === lines.length - 1;
    if (!line.trim()) {
      if (!last && said && !/\s$/.test(said)) said += " ";
      continue;
    }
    said += line;
    if (last) break;
    // A line's end is a pause: a stop, unless it has one (only once the next line shows).
    const stops = /[.!?:;,…]\s*$/.test(line);
    said += stops ? (/\s$/.test(line) ? "" : " ") : ". ";
  }
  // Nothing after its last word: a word still being written is said once whole.
  return said.trimEnd();
}
