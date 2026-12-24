/**
 * `usage.prices` `{ since? }`: what staff look at of the prices plugins set:
 * charges a rule couldn't work out (a field it reads was empty, or no
 * number), so nobody was charged; and uses that rules of two plugins both
 * priced, so the first installed was charged and the other wasn't. By rule,
 * the most first, since a time (30 days, unless said). For platform staff:
 * it says what a business didn't get, never what anything cost. Only reads,
 * so it isn't recorded.
 */
import { defineAction, type Filter, forbidden, people } from "../../../runtime/mod.ts";
import { sight } from "../lib/sight.ts";

const DAYS = 30;

export default defineAction({
  description: "Plugins' prices that couldn't be worked out, or that two plugins set, for staff",
  record: false,
  allow: people,
  run: async (ctx, input: {
    /** @minLength 10 */
    since?: string;
  }) => {
    if (!(await sight(ctx)).costs) throw forbidden("Only platform staff see how prices went.");
    const since = input.since ?? new Date(Date.now() - DAYS * 86_400_000).toISOString();
    const usage = ctx.as().db.collection("usage");
    const by = async (filter: Filter, field: "unpriced" | "clashes") => {
      const groups = await usage.aggregate<
        { _id: { rule: string; plugin?: string; with?: string[] }; uses: number; last: string }
      >([
        { $match: { at: { $gte: since }, rule: { $exists: true }, ...filter } },
        {
          $group: {
            _id: {
              rule: "$rule",
              plugin: "$tags.plugin",
              ...(field === "clashes" ? { with: "$clashes" } : {}),
            },
            uses: { $count: {} },
            last: { $max: "$at" },
          },
        },
      ]);
      return groups.map(({ _id, uses, last }) => ({
        rule: _id.rule,
        ...(_id.plugin ? { plugin: _id.plugin } : {}),
        ...(_id.with ? { with: _id.with } : {}),
        uses,
        last,
      })).sort((a, b) => b.uses - a.uses || (a.rule < b.rule ? -1 : 1));
    };
    const [unpriced, clashes] = await Promise.all([
      by({ unpriced: { $exists: true } }, "unpriced"),
      by({ clashes: { $exists: true } }, "clashes"),
    ]);
    return { unpriced, clashes };
  },
});
