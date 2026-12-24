/**
 * Partners: an org that brings people to the app by a link of its own
 * (`/join/<name>`). `_id` is the link's name, as `partnerName` (lib/partners.ts) keeps it:
 * it never changes, because links are out there and orgs keep it. The orgs that come by the
 * link get the partner's plugin when they first open, and keep whose they are for good
 * (`org.partner`), an ended partner's too: ending one stops its link, nothing else.
 */
import { defineCollection } from "pairz";
import type { PartnerPlugin, PartnerTerms } from "../lib/partners.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PartnerFields {
  // The org that's the partner: one partner an org.
  org: string;
  // What people see it called.
  title: string;
  // The plugin a new org gets, one of `plugins`; none: the app's own default.
  plugin?: string;
  // The plugins approved for it, each at its exact version where there's one.
  plugins: PartnerPlugin[];
  // Its share, as agreed with it.
  terms: PartnerTerms;
  // Its account at the provider that pays it (a `payouts` adapter's). Its bank details are there.
  // One of its test mode (`sandbox`) is nobody's in its live one.
  payee?: { adapter: string; account: string; sandbox?: true };
  // When its link ended; none: it works.
  ended?: string;
  // The staff member who made it.
  by: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Partner = PartnerFields & { _id: string };

export default defineCollection<PartnerFields>({
  indexes: [["org"]],
  queries: {
    /** Whether a name is a partner's whose link works: `/join/<name>` asks. The system's. */
    joinable: {
      description: "Whether a partner's link works",
      run: async (partners, params: { partner: string }) =>
        !!await partners.findOne({ _id: params.partner, ended: { $exists: false } }),
    },
    /** Whether an org is a partner. The system's: orgs ask, each of itself (`partner.is`). */
    has: {
      description: "Whether an org is a partner",
      run: async (partners, params: { org: string }) =>
        !!await partners.findOne({ org: params.org }),
    },
  },
});
