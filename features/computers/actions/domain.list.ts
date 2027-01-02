/**
 * `domain.list` `{ in? }`: the custom domains of a space's published names
 * (`"*"`: of every space the asker reaches but Personal ones), or of every
 * space they reach, each with the DNS records it needs.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import type { Domain } from "../collections/domain.ts";
import { recordsOf } from "../lib/custom-domains.ts";
import { isIn } from "../../spaces/contract.ts";

export default defineAction({
  description: "The custom domains of a space's published names, or of every space you reach",
  allow: people,
  run: async (ctx, input: { in?: string }) => {
    // As the asker: the rules keep to the spaces they reach.
    const domains = await ctx.db.collection<Domain>("domain").find(
      input.in ? { space: isIn(input.in) } : {},
      { sort: { at: 1 } },
    );
    return { domains: domains.map((d) => ({ ...d, records: recordsOf(ctx, d) })) };
  },
});
