/**
 * Usage rolled up by day: for each closed day, one document per group of
 * what totals group and filter by (type, subject, the configured
 * dimensions), as the entries hold them, with their sums. Derived from what
 * events used, so closing a day again rewrites its rollups; nothing records them.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RollupFields {
  day: string;
  type: string;
  subject: string;
  catalog?: string;
  tags?: Record<string, string>;
  // Corrections apart (`""`: of many uses, so it names none), and calls that failed.
  corrects?: string;
  failed?: boolean;
  unpriced?: string[];
  quantities: Record<string, number>;
  cost?: number;
  price?: number;
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  saved?: { cost?: number; price?: number; [field: string]: unknown };
  // Records rolled up.
  /** @integer */
  n: number;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

/**
 * Read by day, and day per type, subject and the default dimensions. An app
 * that rolls up by others adds their indexes
 * (`collections: { usageRollup: { indexes: [["tags.tenant", "day"]] } }`).
 */
export default defineCollection<RollupFields>({
  events: false,
  indexes: [
    ["day"],
    ["type", "day"],
    ["subject", "day"],
    ["tags.agent", "day"],
    ["tags.purpose", "day"],
    ["tags.space", "day"],
    ["tags.plugin", "day"],
  ],
});
