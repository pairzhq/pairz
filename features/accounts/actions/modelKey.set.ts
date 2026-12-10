/**
 * `modelKey.set` `{ provider, key }`: an org's own key for a model provider,
 * added or replaced by its owners and admins, in person; or, with `mine`, a
 * person's own, used first when agents work for them. Sealed, showing only its
 * last characters. Unrecorded: a key is in no event.
 */
import { defineAction, forbidden, inPerson, invalid } from "../../../runtime/mod.ts";
import { seal } from "../lib/seal.ts";
import { settingsOf } from "../lib/settings.ts";
import { boundTo, hintOf, keysOf, ownId, runs } from "../lib/model-keys.ts";

export default defineAction({
  description: "Adds or replaces a key for a model provider: the org's, or your own (mine)",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    provider: string;
    /**
     * @minLength 1
     * @maxLength 4096
     */
    key: string;
    // Your own, used when agents work for you; else the org's.
    mine?: boolean;
  }) => {
    const person = input.mine ? ctx.actor!.id : undefined;
    if (!person && !await runs(ctx)) {
      throw forbidden("Only the org's owners and admins change its keys.");
    }
    if (!await ctx.call<boolean>("models.keyable", { provider: input.provider })) {
      throw invalid(`A key can't be added for "${input.provider}".`);
    }
    const key = input.key.trim();
    if (!key || /\s/.test(key)) throw invalid("That doesn't look like a key.");
    const sealed = await seal(settingsOf(ctx).key, boundTo(ctx, input.provider, person), {
      access: key,
      account: input.provider,
    });
    const hint = hintOf(key);
    await keysOf(ctx).updateOne(
      { _id: person ? ownId(person, input.provider) : input.provider },
      {
        $set: {
          sealed,
          hint,
          by: ctx.actor!.id,
          ...(person ? { person, provider: input.provider } : {}),
          at: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    return { provider: input.provider, hint };
  },
});
