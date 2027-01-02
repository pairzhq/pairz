/**
 * Documents: Markdown, seen by a space, several, or all of them (`in`),
 * with its title and text as they are now and the version they're at (one
 * more with each save; every version is a `documentVersion`), who saved it
 * last and when, and who made it and when. Its queries, for front ends:
 *
 * - `list`: the documents a space sees, or the org's (`{ in: "*" }`: all the
 *   asker sees, but Personal spaces'), latest saved first, each with how it
 *   opens (`excerpt`) instead of its whole text, and what the asker may do
 *   with it (`can`): those a page shows (`limit`), and those that say some
 *   words (`search`), in their title or how they open;
 * - `recent`: the latest saved anywhere the asker reaches (`{ limit }`),
 *   said the same way: what the command palette goes to;
 * - `rights`: what the asker may do with one (`{ document }`).
 */
import { type Collection, defineCollection, type Filter, people, type ReadContext } from "pairz";
import { rightsTo, type Seen, seenIn } from "pairz/features/spaces/contract";
import { excerptOf, fold, type Without } from "../lib/text.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface DocumentFields {
  // Who sees it: spaces, or all of them (spaces' `Seen`).
  in: string[];
  title: string;
  // Markdown.
  text: string;
  // Which version it's at: 1 when made, one more with each save.
  /**
   * @integer
   * @minimum 1
   */
  version: number;
  // Its text's size, in bytes.
  /** @integer */
  size: number;
  // Who made it (`person:ana`, `agent:north`), and when.
  createdBy: string;
  createdAt: string;
  // Who saved it last, and when; for an agent, the person it worked for (`savedFor`).
  savedBy: string;
  savedAt: string;
  savedFor?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Document = DocumentFields & { _id: string };

/** What someone may do with a document: work on it, and, as `whole`, take it away or say who sees it. */
export type Rights = { write: boolean; whole: boolean };

/** A document as a list shows it: everything but its text, how it opens, and what the asker may do. */
export type Listed = Without<Document, "text"> & { excerpt: string; can: Rights };

/** What `list` is asked. */
export type Asked = {
  /** A space, or `"*"`, the org. */
  in: string;
  /** How many, the latest; all of them unless said. */
  limit?: number;
  /** Words each has in its title or how it opens, in any case and accents. */
  search?: string;
};

/** Documents as a list shows them, each with what the asker may do with it. */
async function shown(docs: Document[], ctx: ReadContext): Promise<Listed[]> {
  // Most have the same few lists.
  const rights = new Map<string, Promise<Rights>>();
  const can = (list: Seen) => {
    const key = list.join();
    if (!rights.has(key)) rights.set(key, rightsTo(ctx, list));
    return rights.get(key)!;
  };
  return await Promise.all(docs.map(async ({ text, ...doc }) => ({
    ...doc,
    excerpt: excerptOf(text, doc.title),
    can: await can(doc.in),
  })));
}

/** How many a search goes through at a time. */
const PAGE = 200;

/**
 * The latest `limit` that say every word asked: gone through a page at a time, the latest first,
 * until there are as many, so it never holds them all.
 */
async function saying(
  docs: Pick<Collection<DocumentFields>, "find">,
  where: Filter,
  words: string[],
  limit: number,
): Promise<Document[]> {
  const found: Document[] = [];
  let seen = new Set<string>();
  let last: string | undefined;
  for (;;) {
    const page = (await docs.find(
      last === undefined ? where : { $and: [where, { savedAt: { $lte: last } }] },
      { sort: { savedAt: -1 }, limit: PAGE + seen.size },
    )) as Document[];
    const fresh = page.filter((doc) => !seen.has(doc._id));
    for (const doc of fresh) {
      const text = fold(`${doc.title} ${excerptOf(doc.text, doc.title)}`);
      if (words.every((word) => text.includes(word)) && found.push(doc) === limit) return found;
    }
    if (page.length < PAGE + seen.size || !fresh.length) return found;
    last = page.at(-1)!.savedAt;
    // Saved at the same instant as the last: read again with the next page.
    seen = new Set(page.filter((doc) => doc.savedAt === last).map((doc) => doc._id));
  }
}

export default defineCollection<DocumentFields>({
  indexes: [
    ["in", "savedAt"],
    ["savedAt"],
    { fields: ["savedAt"], where: { "in.1": { $exists: true } } },
  ],
  queries: {
    list: {
      description: "The documents a space sees, or the org's, latest saved first, each with how " +
        "it opens",
      allow: people,
      run: async (docs, asked: Asked, ctx) => {
        if (typeof asked?.in !== "string") return [];
        const limit = Number(asked.limit) > 0 ? Math.floor(Number(asked.limit)) : undefined;
        const words = fold(asked.search ?? "").split(" ").filter(Boolean);
        const where = { in: seenIn(asked.in) };
        const found = words.length
          ? await saying(docs, where, words, limit ?? Infinity)
          : await docs.find(where, { sort: { savedAt: -1 }, ...(limit ? { limit } : {}) });
        return await shown(found as Document[], ctx);
      },
    },
    recent: {
      description: "The latest documents saved anywhere the asker reaches",
      allow: people,
      run: async (docs, params: { limit?: number } = {}, ctx) => {
        const limit = Math.min(Math.max(Number(params?.limit) || 30, 1), 100);
        const found = await docs.find({}, { sort: { savedAt: -1 }, limit });
        return await shown(found as Document[], ctx);
      },
    },
    rights: {
      description: "What the asker may do with a document: work on it, and all of it",
      allow: people,
      run: async (docs, { document }: { document: string }, ctx): Promise<Rights> => {
        const doc = await docs.findOne({ _id: document }, { projection: { in: 1 } });
        return doc ? await rightsTo(ctx, doc.in) : { write: false, whole: false };
      },
    },
  },
});
