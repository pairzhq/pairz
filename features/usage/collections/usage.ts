/** The ledger: one record per use, rated as it was recorded. Appended only. */
import {
  defineCollection,
  type Filter,
  people,
  personOf,
  type ReadCollection,
} from "../../../runtime/mod.ts";
import { categoriesOf, rollupsOf } from "../lib/settings.ts";
import { priceOnly, totals } from "../lib/totals.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface UsageFields {
  meter: string;
  subject: string;
  // The catalog entry it was priced by, when no rate named it.
  catalog?: string;
  quantities: Record<string, number>;
  tags?: Record<string, string>;
  // USD.
  cost?: number;
  price?: number;
  // Each by part (USD): the units, `input` and `output` less the parts priced apart.
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  // What caching saved (USD), less what writing the cache cost more.
  saved?: { cost?: number; price?: number; [field: string]: unknown };
  // Who rated each: `app`, or the catalog and its date; `cost` for a price at
  // cost. A record without a price's (from before every use had one) is
  // priced at its cost.
  rated?: Record<string, unknown>;
  // What nothing priced: `cost`, `price`.
  unpriced?: string[];
  // An adjustment: the record whose rating it corrects (its quantities are none).
  adjusts?: string;
  // "adjustment" for one; absent for a use.
  kind?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type UsageRecord = UsageFields & { _id: string };

/**
 * What the ledger is read by: time, and time per meter, subject and thread;
 * a turn's records (activity shows them together). An app adds its own
 * (`collections: { usage: { indexes: [["tags.tenant", "at"]] } }`).
 */
const INDEXES = [["at"], ["meter", "at"], ["subject", "at"], ["tags.thread", "at"], [
  "tags.turn",
]];

export default defineCollection<UsageFields>({
  records: true,
  indexes: INDEXES,
  queries: {
    /**
     * Totals of the records matching `filter`, grouped `by` fields
     * (`["day", "tags.agent"]`, `["category"]`), summing `units` (input,
     * output, cached, cacheWrite, reasoning, seconds and calls by default).
     * Whole closed days come from their rollups when those hold what's asked.
     */
    totals: {
      description: "Totals of the usage records matching a filter, grouped by fields",
      // A person sees their own usage, at its price; the system, everyone's, cost too.
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (records, untyped = {}, ctx) => {
        const params = untyped as { filter?: Filter; by?: string[]; units?: string[] };
        // Anyone but the system sees their person's own (an agent, its person's).
        const person = !!ctx.actor && ctx.actor.kind !== "system";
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
    /** The records matching `filter`, newest first. */
    list: {
      description: "The usage records matching a filter, newest first",
      run: (records, untyped = {}) => {
        const params = untyped as { filter?: Filter; limit?: number };
        return records.find(params.filter ?? {}, { sort: { at: -1 }, limit: params.limit ?? 100 });
      },
    },
  },
});
