/**
 * `modelKey.may`: whether the person asking may change the org's keys for
 * model providers (they run the org).
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { runs } from "../lib/model-keys.ts";

export default defineAction({
  description: "Whether you may change the org's keys for model providers",
  record: false,
  allow: people,
  run: async (ctx, _: Record<string, never>) => ({ set: await runs(ctx) }),
});
