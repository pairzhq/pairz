/**
 * `computer.unpreview` `{ label }`: takes a preview away, unpublished first:
 * its address no longer opens, and variables of its own go. For whoever made it, or the space's
 * managers; never platform staff on a computer that isn't theirs.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { hostsOf } from "../lib/claims.ts";
import { previewsOf } from "../lib/preview.ts";
import { notStaffOn, previewToChange, unpublish } from "../lib/publish.ts";

export default defineAction({
  description: "Takes a preview away: its address no longer opens",
  allow: people,
  run: async (ctx, input: { label: string }) => {
    const { domains } = previewsOf(ctx);
    const found = await previewToChange(ctx, input.label);
    await notStaffOn(ctx, found.computer);
    await unpublish(ctx, found);
    const system = ctx.as().db;
    await system.collection("preview").deleteOne({ _id: found._id });
    await system.collection("envVar").deleteMany({ space: found.space, app: found._id });
    const hosts = hostsOf(ctx);
    await hosts.releaseName?.(found._id);
    // Claimed by host before labels were names, on the domain of then.
    for (const domain of domains) await hosts.releaseHost?.(`${found._id}.${domain}`);
    return { removed: found._id };
  },
});
