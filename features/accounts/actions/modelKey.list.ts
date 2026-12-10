/**
 * `modelKey.list`: the org's keys for model providers, nothing secret (each
 * provider, and its key's last characters). For trusted code only: the models
 * feature's `modelKeys` resource.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { keysOf } from "../lib/model-keys.ts";

export default defineAction({
  // No `allow`: only the system (a model call, the models feature) asks it.
  record: false,
  run: async (ctx, _: Record<string, never>) =>
    (await keysOf(ctx).find({ person: { $exists: false } })).map((k) => ({
      provider: k._id,
      ...(k.hint ? { hint: k.hint } : {}),
    })),
});
