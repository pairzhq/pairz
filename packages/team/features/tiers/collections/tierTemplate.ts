/**
 * The org's tiers, as it keeps them (`tierTemplate`, one per tier, by its
 * name): its version of one of the app's (kinds' chains changed, its
 * fallbacks on members' plans, a title, its place among them, or `off`: taken
 * away), or one it made (`made`, whole).
 * Changed only through `tiers.save`, `tiers.order`, `tiers.remove` and
 * `tiers.restore`, by the org's owners and admins; everyone in the org reads
 * them, through `modelChoice.offered`.
 */
import { defineCollection, type Json } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface TierTemplateFields {
  title?: string;
  description?: string;
  order?: number;
  // Kinds of work's chains, by kind.
  agents?: Record<string, unknown>;
  // Models tried on members' plans after any chain, where the org says (`plansFirst`).
  fallbacks?: Json[];
  off?: boolean;
  made?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<TierTemplateFields>({});
