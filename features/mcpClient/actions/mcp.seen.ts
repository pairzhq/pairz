/**
 * `mcp.seen`: who sees an integration, once `seen.set` checked who may. Each
 * person's sign-in stays theirs, and goes on wherever they have it. One
 * account for everyone is for spaces someone names, since a manager signs in
 * for theirs: all spaces don't share one.
 */
import { defineAction, invalid } from "../../../runtime/mod.ts";
import { ORG } from "../../spaces/contract.ts";
import { modeOf, servers } from "../lib/catalog.ts";

export default defineAction({
  description: "Changes which spaces see an integration",
  // No `allow`: only `seen.set` calls it, as the system.
  atomic: true,
  run: async (ctx, { id: _id, in: list }: { id: string; in: string[] }) => {
    const entry = (await servers(ctx).findOne({ _id }))!;
    if (list.includes(ORG) && modeOf(entry) === "space") {
      throw invalid(
        "It's used with one account, which a space's manager connects: pick the spaces, not all.",
      );
    }
    await servers(ctx).updateOne({ _id }, { $set: { in: list } });
    return {};
  },
});
