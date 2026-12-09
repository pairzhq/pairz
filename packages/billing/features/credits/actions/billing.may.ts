/**
 * `billing.may` `{}`: the same as `billing.check`, for a read (the sizes on
 * offer), which can't write: without a fresh `room` it says yes, and the real
 * thing decides.
 */
import { defineAction } from "pairz";
import { settingsOf } from "../lib/settings.ts";
import { OK, rooms, verdictOf } from "../lib/standing.ts";

export default defineAction({
  description: "Whether the org can spend now, as far as a read can tell",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    if (!settingsOf(ctx).enforce) return OK;
    const room = await rooms(ctx).findOne({ _id: "room" });
    return room && new Date().toISOString() < room.until ? verdictOf(room) : OK;
  },
});
