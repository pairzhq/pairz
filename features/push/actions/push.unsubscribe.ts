/**
 * `push.unsubscribe` `{ endpoint }` (this browser) or `{ id }` (another of
 * their devices, from the list): turns notifications off, in person, for one
 * of their own devices. Unrecorded: an endpoint is in no event.
 */
import { defineAction, inPerson, invalid } from "../../../runtime/mod.ts";
import { subscriptionId } from "../lib/settings.ts";

export default defineAction({
  description: "Turns notifications off for one of your devices: this one, or one in your list",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 2048 */
    endpoint?: string;
    /** @maxLength 64 */
    id?: string;
  }) => {
    const _id = input.id ?? (input.endpoint ? await subscriptionId(input.endpoint) : undefined);
    if (!_id) throw invalid("Say which device: its endpoint or its id.");
    const { deletedCount } = await ctx.as().db.collection("pushSubscription")
      .deleteOne({ _id, person: ctx.actor!.id });
    return { removed: deletedCount > 0 };
  },
});
