/** Memories: one statement each, with an embedding vector field for semantic recall. */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { LIMIT, readable, RELEVANT, type Scope } from "../lib/scope.ts";
import { search } from "../lib/search.ts";
import { seenIn } from "../../spaces/contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface MemoryFields {
  text: string;
  // `person:<name>`, `agent:<name>`, `thread:<id>` or `everyone`.
  about: string;
  // Always in mind, rather than recalled when relevant.
  core?: boolean;
  // Who sees it: whoever sees where it was learned (spaces' `Seen`), so it comes up by itself only
  // where everyone does (lib/scope.ts).
  in?: string[];
  // Who wrote it: an agent, or `memory` (the extractor).
  by: string;
  source?: { thread?: string; message?: string; [field: string]: unknown };
  // What it said before its last update.
  was?: string;
  at: string;
  updated?: string;
  // Kept while the org couldn't spend on its vector, so words alone find it: the next memory kept
  // with one gives it its own.
  unembedded?: boolean;
  // When it was forgotten; forgotten memories stay, out of sight, for the record.
  forgotten?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Memory = MemoryFields & { _id: string };

export default defineCollection<MemoryFields>({
  vectors: ["embedding"],
  queries: {
    /**
     * Core memories a scope can read, oldest first: what agents always have
     * in mind. With `before`, those learned by then (a conversation's start:
     * what it begins knowing stays the same, so its prompt stays cached).
     */
    core: {
      description: "Core memories a scope can read, oldest first: what agents always have in mind",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (memories, params) => {
        const scope = params as Scope & { before?: string };
        return memories.find(
          {
            ...readable(scope),
            core: true,
            ...(scope.before ? { at: { $lt: scope.before } } : {}),
          },
          { sort: { at: 1 }, limit: LIMIT.core },
        );
      },
    },
    /** Everything remembered (not forgotten), newest first: everywhere, or what a space sees (`in`; `*`, the org). */
    list: {
      description: "Everything remembered, newest first: everywhere, or what a space sees",
      allow: people,
      run: (memories, params = {}) => {
        const p = params as { limit?: number; in?: string };
        return memories.find({
          forgotten: { $exists: false },
          ...(p.in ? { in: seenIn(p.in) } : {}),
        }, {
          sort: { at: -1 },
          limit: p.limit ?? 50,
        });
      },
    },
    /**
     * The memories most relevant to a text (or several: each scores by the
     * closest), for a scope: core ones aside,
     * unless learned `since` (after a conversation's start: it has them only
     * as they come up). If finding them fails (an embedder's 401, a timeout),
     * it finds none: the failure is logged and counted, and the turn goes on.
     */
    relevant: {
      description: "The memories most relevant to a text, for a scope: core ones aside",
      run: async (_memories, params, ctx) => {
        const p = params as Scope & { text: string | string[]; since?: string };
        try {
          return await search(ctx, p, p.text, LIMIT.relevant, {
            least: RELEVANT,
            ...(p.since ? { coreSince: p.since } : {}),
          });
        } catch (error) {
          // Recall helps a turn, it isn't the turn: without memories, the turn goes on.
          const message = error instanceof Error ? error.message : String(error);
          console.error("memory: recall failed, the turn goes on without it:", message);
          ctx.metrics.counter("pairz.memory.recall_failures", {
            description: "Turns that went on without recalled memories because recall failed",
          }).add(1);
          return [];
        }
      },
    },
  },
});
