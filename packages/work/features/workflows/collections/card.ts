/**
 * Cards: one real outcome each, in a workflow (`workflow`), in one of its columns
 * (`column`), at an `order` there (lowest first), the same for every space that
 * sees it. Each says who sees it (`in`), by the spaces feature's rules: the
 * spaces it's for (`own`), and those its workflow has see every card (`watch`).
 */
import { defineCollection, people } from "pairz";
import { chosen } from "../lib/find.ts";
import { linksOf, pointingOf } from "../lib/linked.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a card as the contract's `Card`.
interface CardFields {
  in: string[];
  // Whose it is, of those: who may share it or take it away. The rest only watch.
  own: string[];
  workflow: string;
  column: string;
  order: number;
  title: string;
  description?: string;
  assignee?: string;
  labels?: string[];
  due?: string;
  // Its workflow's own fields, by their ids.
  fields?: Record<string, string | number | boolean>;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CardFields>({
  indexes: [
    // By place, for its column in order, a finished one's first cards, and a card's neighbours.
    ["workflow", "column", "order"],
    // The same, of what a space sees of it.
    ["workflow", "column", "in", "order"],
    // The latest made, to choose one from: a space's, and everyone's.
    ["in", "at"],
    ["at"],
  ],
  queries: {
    /** What a card points to, and what points to it, as its asker may see them (`Links`). */
    links: {
      description: "What a card points to, and the latest that point to it",
      allow: people,
      input: {
        type: "object",
        properties: {
          card: { type: "string", minLength: 1 },
          latest: { type: "integer", minimum: 1 },
        },
        required: ["card"],
        additionalProperties: false,
      },
      run: (_cards, { card, latest }: { card: string; latest?: number }, ctx) =>
        linksOf(ctx, card, latest),
    },
    /** What each of several cards points to, by its id (`Pointing`). */
    pointing: {
      description: "What each of several cards points to",
      allow: people,
      input: {
        type: "object",
        properties: { cards: { type: "array", items: { type: "string" } } },
        required: ["cards"],
        additionalProperties: false,
      },
      run: (_cards, { cards }: { cards: string[] }, ctx) => pointingOf(ctx, cards),
    },
    /** Cards the asker sees, the latest made first, whose title has every word typed. */
    find: {
      description: "Cards to choose from, by the words of their titles, the latest made first",
      allow: people,
      input: {
        type: "object",
        properties: {
          typed: { type: "string", maxLength: 300 },
          workflow: { type: "string" },
          not: { type: "string" },
          limit: { type: "integer", minimum: 1 },
        },
        additionalProperties: false,
      },
      run: (_cards, asked: Parameters<typeof chosen>[1], ctx) => chosen(ctx, asked),
    },
  },
});
