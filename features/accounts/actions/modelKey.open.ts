/**
 * `modelKey.open` `{ provider, person? }`: the key a model call for `person`
 * uses at a provider: their own first, then the org's. For trusted code only,
 * and unrecorded.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { unseal } from "../lib/seal.ts";
import { settingsOf } from "../lib/settings.ts";
import { boundTo, keysOf, ownId } from "../lib/model-keys.ts";

export default defineAction({
  // No `allow`: only the system (a model call, the models feature) asks it.
  record: false,
  run: async (ctx, input: { provider: string; person?: string }) => {
    // The person's own first, then the org's.
    const own = input.person
      ? await keysOf(ctx).findOne({ _id: ownId(input.person, input.provider) })
      : null;
    const found = own ?? await keysOf(ctx).findOne({ _id: input.provider });
    if (!found) return null;
    const { access } = await unseal(
      settingsOf(ctx).key,
      boundTo(ctx, input.provider, own ? input.person : undefined),
      found.sealed,
    );
    return access;
  },
});
