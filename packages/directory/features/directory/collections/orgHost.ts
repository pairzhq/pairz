/**
 * Hosts orgs claimed (`shop.example.com`, an app's own): the directory
 * hands a request to one to that org's routes by host (see
 * lib/handlers/forward.ts), and the app's front sends it straight to `target`
 * when there's one (an app running elsewhere: its Cloud Run URL). A host is
 * one org's at a time.
 *
 * A name (`<name>.*`, its `_id`) is a host's first label on whichever
 * domain: `shop` claims `shop.pairz.app` and `shop.copilotz.app` at once
 * (a name published on every publish domain, a preview's label on every
 * preview domain), so the domains can change without claiming again. A
 * host's own claim comes first; the org's runtime checks the domain.
 */
import { defineCollection } from "pairz";
import { nameOf } from "../lib/hosts.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface OrgHostFields {
  // The org whose it is.
  org: string;
  // Where the front sends its requests, rather than to the app.
  target?: string;
  // What it serves in the org (a preview's label), for whoever reads the claims.
  preview?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type OrgHost = OrgHostFields & { _id: string };

export default defineCollection<OrgHostFields>({
  indexes: [["org"]],
  queries: {
    /**
     * Whose a host is, and where its requests go: `{ org, target? }`, or
     * null. Its own claim, else its first label's name. The system's.
     */
    resolve: {
      description: "Whose a host is, and where its requests go",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (hosts, params) => {
        const host = String((params as { host: string }).host ?? "").toLowerCase();
        const found = await hosts.findOne({ _id: host }) ??
          (/^[^.*]+\.[^*]/.test(host) ? await hosts.findOne({ _id: nameOf(host) }) : null);
        return found ? { org: found.org, ...(found.target ? { target: found.target } : {}) } : null;
      },
    },
  },
});
