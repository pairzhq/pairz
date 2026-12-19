/**
 * Finding a tool by what it does: BM25 over each tool's source, name
 * (weighted most), description and top-level parameter names, all split into
 * words (`createIssue`, `create_issue` and "create issue" are the same).
 * In the process, from what's given: no network, no embeddings. It knows
 * nothing of MCP: any tool that has a name, a description and an input
 * schema can be searched (tools of the app and of tool sources (MCP servers) alike).
 */

const STOP = new Set(
  "a an and any are as at be by do for from get has have i in is it its me my of on or our so that the their them they this to us was we with you your"
    .split(" "),
);

/** One word's plain form: lower case, a plural's `s` off. */
const stem = (word: string) =>
  word.length > 4 && word.endsWith("ies")
    ? `${word.slice(0, -3)}y`
    : word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word;

/** Text, or an identifier, as the words it's made of. */
export function words(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}

/** A tool, as search sees it. source: where it comes from (an MCP server's name, say). */
export type ToolEntry = {
  name: string;
  description?: string;
  /** Its input schema: its top-level property names count. */
  input?: unknown;
  source: string;
};
/** How much each part of an entry counts. */
const WEIGHT = { source: 1, name: 3, description: 1, params: 2 };

const K1 = 1.2;
const B = 0.75;

/** The best `limit` of `entries` for `query`, best first; none that share no word with it. */
export function search<T extends ToolEntry>(entries: T[], query: string, limit: number): T[] {
  const docs = entries.map((item) => {
    const counts = new Map<string, number>();
    const add = (text: string, weight: number) => {
      for (const w of words(text)) counts.set(w, (counts.get(w) ?? 0) + weight);
    };
    add(item.source, WEIGHT.source);
    add(item.name, WEIGHT.name);
    add(item.description ?? "", WEIGHT.description);
    const props = (item.input as { properties?: unknown } | undefined)?.properties;
    if (props && typeof props === "object") {
      for (const p of Object.keys(props)) add(p, WEIGHT.params);
    }
    let length = 0;
    for (const n of counts.values()) length += n;
    return { item, counts, length };
  });
  const average = docs.reduce((sum, d) => sum + d.length, 0) / (docs.length || 1);
  const asked = [...new Set(words(query))];
  const idf = new Map(asked.map((w) => {
    const has = docs.filter((d) => d.counts.has(w)).length;
    return [w, Math.log(1 + (docs.length - has + 0.5) / (has + 0.5))];
  }));
  return docs
    .map((d) => ({
      item: d.item,
      score: asked.reduce((sum, w) => {
        const tf = d.counts.get(w) ?? 0;
        return sum + idf.get(w)! * tf * (K1 + 1) / (tf + K1 * (1 - B + B * d.length / average));
      }, 0),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.item);
}
