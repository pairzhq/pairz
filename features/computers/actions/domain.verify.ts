/**
 * `domain.verify` `{ host }`: looks for a claimed domain's TXT record
 * (see lib/domains.ts); found, it's served from then on (`verified`). For
 * those who may change its published preview, people only.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { domainToChange, inPeople, recordsOf } from "../lib/custom-domains.ts";
import { recordName, verifyDomain } from "../lib/domains.ts";

export default defineAction({
  description: "Looks for a domain's TXT record: found, the domain is served from then on",
  allow: people,
  run: async (ctx, input: {
    /**
     * @minLength 4
     * @maxLength 253
     */
    host: string;
  }) => {
    inPeople(ctx);
    const { domain, preview } = await domainToChange(ctx, input.host);
    const checked = await verifyDomain(ctx, domain, preview);
    return {
      ...checked,
      records: recordsOf(ctx, checked.domain),
      ...(checked.found ? {} : {
        why: `There's no TXT record ${recordName(domain._id)} saying ${domain.token} yet. ` +
          "DNS can take a while: try again in a few minutes.",
      }),
    };
  },
});
