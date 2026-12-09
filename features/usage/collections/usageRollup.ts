/**
 * Usage rolled up by day: for each closed day, one document per group of
 * what totals group and filter by (meter, subject, the configured
 * dimensions), as the records hold them, with their sums. Derived from the
 * ledger, so closing a day again rewrites its rollups; nothing records them.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RollupFields {
  day: string;
  meter: string;
  subject: string;
  catalog?: string;
  tags?: Record<string, string>;
  kind?: string;
  unpriced?: string[];
  quantities: Record<string, number>;
  cost?: number;
  price?: number;
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  saved?: { cost?: number; price?: number; [field: string]: unknown };
  // Who rated the price (`rated.price`), as the records say: none for those priced at cost before.
  rated?: { price?: string; [field: string]: unknown };
  // Records rolled up.
  /** @integer */
  n: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/**
 * Read by day, and day per meter, subject and the default dimensions. An app
 * that rolls up by others adds their indexes
 * (`collections: { usageRollup: { indexes: [["tags.tenant", "day"]] } }`).
 */
export default defineCollection<RollupFields>({
  events: false,
  indexes: [
    ["day"],
    ["meter", "day"],
    ["subject", "day"],
    ["tags.agent", "day"],
    ["tags.purpose", "day"],
    ["tags.space", "day"],
  ],
});
