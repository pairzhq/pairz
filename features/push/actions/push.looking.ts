/**
 * `push.looking` `{ tab, visible }`: a tab of the person's says it shows the
 * app, or no longer does; while it does, it says so again every half minute.
 * Unrecorded: a tab's comings and goings are nobody's history.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Says whether a tab of yours shows the app now",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @pattern ^[A-Za-z0-9_-]{8,64}$ */
    tab: string;
    visible: boolean;
  }) => {
    const person = ctx.actor!.id;
    const _id = `${person}:${input.tab}`;
    await ctx.as().db.collection("pushLooking").replaceOne(
      { _id },
      { _id, person, visible: input.visible, at: new Date().toISOString() },
      { upsert: true },
    );
    return { ok: true };
  },
});
