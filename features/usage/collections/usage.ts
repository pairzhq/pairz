/**
 * What was used, as the events of the work that used it keep it: each entry
 * reads as a document, with its event's id. Nothing writes it: work says what
 * it used (`ctx.use`, or `use`, which rates it), and a mistake is put right
 * with an entry of its own (`usage.correct`).
 */
import {
  defineCollection,
  type Filter,
  people,
  personOf,
  type ReadCollection,
} from "../../../runtime/mod.ts";
import { categoriesOf, rollupsOf } from "../lib/settings.ts";
import { pricesOnly } from "../lib/sight.ts";
import { priceOnly, totals } from "../lib/totals.ts";
import { unchargedSince } from "../lib/uncharged.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface UsageFields {
  // The event it's on.
  event: string;
  // What kind of use, and of what: `llm`, and a model; `search`, and an engine.
  type: string;
  subject: string;
  // The catalog entry it was priced by, when no rate named it.
  catalog?: string;
  quantities: Record<string, number>;
  // Whose it was and where: `agent`, `person`, `space`, `thread`, and what else its code says.
  tags?: Record<string, string>;
  // USD.
  cost?: number;
  price?: number;
  // Each by part (USD): the units, `input` and `output` less the parts priced apart.
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  // What caching saved (USD), less what writing the cache cost more.
  saved?: { cost?: number; price?: number; [field: string]: unknown };
  // Who rated each: `app`, or the catalog and its date; `cost` for a price at cost; `rule`;
  // `correction`.
  rated?: Record<string, unknown>;
  // What nothing priced: `cost`, `price`.
  unpriced?: string[];
  // The rule that set its price, when one did, and those of other plugins that matched it too.
  rule?: string;
  clashes?: string[];
  // A correction: the entry whose cost and price it puts right (its quantities are none).
  corrects?: string;
  // A call that failed or was stopped before anything said how much it used.
  failed?: boolean;
  at: string;
  // Open: an entry may hold other fields.
  [field: string]: unknown;
}

export type UsageRecord = UsageFields & { _id: string };

export default defineCollection<UsageFields>({
  from: "usage",
  queries: {
    /**
     * Totals of the entries matching `filter`, grouped `by` fields
     * (`["day", "tags.agent"]`, `["category"]`), summing `units` (input,
     * output, cached, cacheWrite, reasoning, seconds and calls by default).
     * Whole closed days come from their rollups when those hold what's asked.
     */
    totals: {
      description: "Totals of what was used, matching a filter, grouped by fields",
      // A person sees their own usage, at its price; the system, everyone's, cost too.
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (records, untyped = {}, ctx) => {
        const params = untyped as { filter?: Filter; by?: string[]; units?: string[] };
        // Anyone but the system sees their person's own (an agent, its person's).
        const person = !!ctx.actor && ctx.actor.kind !== "system";
        if (person) pricesOnly(params);
        const found = await totals(
          records as ReadCollection<UsageRecord>,
          person
            ? { ...params, filter: { ...params.filter, "tags.person": personOf(ctx.actor) ?? "" } }
            : params,
          { db: ctx.db, rollups: rollupsOf(ctx), categories: categoriesOf(ctx) },
        );
        return person ? found.map(priceOnly) : found;
      },
    },
    /**
     * What uses nobody was charged for cost since `from` (an ISO time), in
     * USD: a cost, so only the system asks.
     */
    uncharged: {
      description: "What uses nobody was charged for cost since a time",
      run: (_records, params, ctx) =>
        unchargedSince(ctx.db, rollupsOf(ctx), (params as { from: string }).from),
    },
    /** The entries matching `filter`, newest first. */
    list: {
      description: "What was used, matching a filter, newest first",
      run: (records, untyped = {}) => {
        const params = untyped as { filter?: Filter; limit?: number };
        return records.find(params.filter ?? {}, { sort: { at: -1 }, limit: params.limit ?? 100 });
      },
    },
  },
});
