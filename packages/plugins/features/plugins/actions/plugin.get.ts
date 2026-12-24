/** `plugin.get`: one plugin in a space: what it adds, reaches and charges, and how it stands there. Unrecorded. */
import { defineAction, people } from "pairz";
import { must } from "pairz/features/spaces/contract";
import { shown } from "../lib/shown.ts";

export default defineAction({
  description: "Shows what a plugin adds, reaches and charges, and where it stands in a space",
  record: false,
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    plugin: string;
    /** @minLength 1 */
    space: string;
  }) => {
    await must(ctx, "read", input.space, "You can't see that space.");
    return await shown(ctx, input.plugin, input.space);
  },
});
