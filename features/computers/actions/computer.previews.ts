/**
 * `computer.previews` `{ in? }`: a space's previews, as the asker sees them, each with its address;
 * with `"*"`, those of every space they reach but Personal ones.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import type { Preview } from "../collections/preview.ts";
import { previewsOf, spaceOf } from "../lib/preview.ts";
import { previewUrl } from "../lib/preview-url.ts";
import { isIn } from "../../spaces/contract.ts";

export default defineAction({
  description: "A space's previews: what its computers serve, at addresses of their own",
  allow: people,
  run: async (ctx, input: { in?: string }) => {
    const { domain } = previewsOf(ctx);
    // As the asker: the rules keep to the spaces they reach.
    const previews = await ctx.db.collection<Preview>("preview").find({
      space: isIn(await spaceOf(ctx, input.in)),
    }, { sort: { at: -1 } });
    return { previews: previews.map((p) => ({ ...p, url: previewUrl(domain, p._id) })) };
  },
});
