/**
 * Kinds of work an org added (`tierKind`, by name): what it's called, and
 * the app's kind it starts from, whose chain it takes in any tier that
 * doesn't name it. Through `tiers.kind`, by owners and admins.
 */
import { defineCollection } from "pairz";

interface TierKindFields {
  title: string;
  description?: string;
  base: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<TierKindFields>({});
