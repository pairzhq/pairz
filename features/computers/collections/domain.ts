/**
 * Custom domains: a host of an org's own (`shop.example.com`, its `_id`)
 * that answers for a name it published, as `<name>.<publish domain>` does
 * (see lib/domains.ts). Claimed, it waits (`token`) until a DNS TXT
 * record `_pairz.<host>` says the token, which proves the org holds the
 * host; checked then (`domain.verify`), it's `verified`, claimed for the
 * org where many are served (the directory's), and served. It lives in the
 * published app's space, whose members see it, as they see its previews.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface DomainFields {
  // The published name it answers for.
  name: string;
  space: string;
  // What the TXT record `_pairz.<host>` says to prove it's the org's.
  token: string;
  // Who claimed it.
  by: string;
  at: string;
  // When the TXT record was found: from then on, it's served.
  verified?: string;
  // What the app's TLS said of it once verified (`customHostnames`): its certificate's state.
  certificate?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<DomainFields>({
  indexes: [["space"], ["name"]],
  queries: {
    /** A verified host's domain: the web host's, as the system, for each request. */
    host: {
      description: "A custom domain by its host, once it's verified",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (domains, params) => {
        const { host } = params as { host?: string };
        const found = await domains.findOne({ _id: String(host ?? "").toLowerCase() });
        return found?.verified ? found : null;
      },
    },
  },
});

export type Domain = DomainFields & { _id: string };
