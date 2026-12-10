/**
 * `domain.claim` `{ host, name }`: the host is to answer for the published
 * name (see lib/domains.ts): the DNS records to make (`records`: the TXT
 * record that proves it's yours, and where its CNAME points when the app
 * says), and the domain, waiting to be verified (`domain.verify`).
 *
 * For those who may change the published preview: who made it, or who
 * manages its space; never platform staff on a computer that isn't theirs.
 * People only: agents don't add domains. Only where the app says where a
 * domain points (`publish.cname`): without it, `claim` refuses and the page
 * doesn't offer them.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import { fail } from "../lib/claims.ts";
import { inPeople, publishedAs, recordsOf } from "../lib/custom-domains.ts";
import { claimDomain } from "../lib/domains.ts";
import { settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "Claims a domain of yours for a published name: the DNS records that prove it",
  allow: people,
  run: async (ctx, input: {
    /**
     * @minLength 4
     * @maxLength 253
     */
    host: string;
    name: string;
  }) => {
    inPeople(ctx);
    // Where a domain points is the app's to say: without it, there are no custom domains.
    if (!settingsOf(ctx).publish?.cname) {
      throw fail("Custom domains aren't offered here.", "unavailable");
    }
    const preview = await publishedAs(ctx, input.name.toLowerCase());
    const domain = await claimDomain(ctx, preview, input.host, personOf(ctx.actor)!);
    return { domain, records: recordsOf(ctx, domain) };
  },
});
