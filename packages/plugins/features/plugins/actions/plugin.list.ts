/** `plugin.list`: a space's plugins, those the app offers and those installed, and whether the asker may install. Unrecorded. */
import { defineAction, people } from "pairz";
import { may, must } from "pairz/features/spaces/contract";
import { listed } from "../lib/shown.ts";

export default defineAction({
  description: "Lists the plugins a space may have, and where each stands there",
  record: false,
  allow: people,
  run: async (ctx, { space }: {
    /** @minLength 1 */
    space: string;
  }) => {
    await must(ctx, "read", space, "You can't see that space.");
    return { manage: await may(ctx, "manage", space), plugins: await listed(ctx, space) };
  },
});
