/**
 * `computer.unpublish` `{ label }`: a published preview's name goes, with
 * its custom domains; the preview stays, open to anyone with its link. For
 * whoever made it, or those who manage its space; never platform staff on a
 * computer that isn't theirs.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { notStaffOn, previewToChange, unpublish } from "../lib/publish.ts";

export default defineAction({
  description: "Unpublishes a preview: its name goes, with its custom domains",
  allow: people,
  run: async (ctx, input: { label: string }) => {
    const found = await previewToChange(ctx, input.label);
    await notStaffOn(ctx, found.computer);
    await unpublish(ctx, found);
    return { label: found._id, ...(found.name ? { unpublished: found.name } : {}) };
  },
});
