/**
 * `domain.remove` `{ host }`: a custom domain is no longer served, nor the
 * org's. For those who may change its published preview, people only.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { domainToChange, inPeople } from "../lib/custom-domains.ts";
import { removeDomain } from "../lib/domains.ts";

export default defineAction({
  description: "Takes a custom domain away: it's no longer served",
  allow: people,
  run: async (ctx, input: {
    /**
     * @minLength 4
     * @maxLength 253
     */
    host: string;
  }) => {
    inPeople(ctx);
    const { domain } = await domainToChange(ctx, input.host);
    await removeDomain(ctx, domain._id);
    return { removed: domain._id };
  },
});
