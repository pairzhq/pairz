/** Goes on with a run whose tool waited for a yes, once someone answered (chat's `approval.answered`). */
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Approval } from "../../chat/contract.ts";
import { goOn } from "../lib/fire.ts";

export default defineProcessor({
  on: "approval.answered",
  as: "routines",
  key: (event) => String(event.data.run),
  run: async (ctx, event) => {
    const asked = await ctx.db.collection<Approval>("approval").findOne({
      _id: String(event.data.approval),
    });
    if (asked) await goOn(ctx, asked);
  },
});
