/**
 * `email.prune`: what's past goes: sign-ups never confirmed, codes and links
 * past their time, and counters whose window is over. The feature's schedule
 * calls it every ten minutes; nobody outside may.
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Drops email sign-in's codes, links and counters that are past",
  record: false,
  run: async (ctx, _input: Record<string, never>) => {
    const db = ctx.as().db;
    const now = Date.now();
    const codes = await db.collection("email_code").deleteMany({
      until: { $lte: new Date(now).toISOString() },
    });
    await db.collection("email_rate").deleteMany({ until: { $lte: now } });
    return { gone: codes.deletedCount };
  },
});
