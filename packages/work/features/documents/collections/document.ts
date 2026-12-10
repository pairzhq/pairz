/**
 * Documents: Markdown that lives in a space (`in`), shared like its chats,
 * with its title and text as they are now and the version they're at (one
 * more with each save; every version is a `documentVersion`), who saved it
 * last and when, and who made it and when. Its queries, for front ends:
 *
 * - `list`: a space's documents (`{ in }`), latest saved first, each with
 *   how it opens (`excerpt`) instead of its whole text;
 * - `recent`: the latest saved anywhere the asker reaches (`{ limit }`),
 *   said the same way: what the command palette goes to.
 */
import { defineCollection, people } from "pairz";
import { excerptOf, type Without } from "../lib/text.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface DocumentFields {
  // The space it's in.
  in: string;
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

/** A document as a list shows it: everything but its text, and how it opens. */
export type Listed = Without<Document, "text"> & { excerpt: string };

export const listed = ({ text, ...doc }: Document): Listed => ({
  ...doc,
  excerpt: excerptOf(text, doc.title),
});

export default defineCollection<DocumentFields>({
  indexes: [["in"], ["in", "savedAt"], ["savedAt"]],
  queries: {
    list: {
      description: "A space's documents, latest saved first, each with how it opens",
      allow: people,
      run: async (docs, params: { in: string }) => {
        if (typeof params?.in !== "string") return [];
        const found = await docs.find({ in: params.in }, { sort: { savedAt: -1 } });
        return found.map((d) => listed(d as Document));
      },
    },
    recent: {
      description: "The latest documents saved anywhere the asker reaches",
      allow: people,
      run: async (docs, params: { limit?: number } = {}) => {
        const limit = Math.min(Math.max(Number(params?.limit) || 30, 1), 100);
        const found = await docs.find({}, { sort: { savedAt: -1 }, limit });
        return found.map((d) => listed(d as Document));
      },
    },
  },
});
