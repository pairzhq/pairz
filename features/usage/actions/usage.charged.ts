/**
 * `usage.charged` `{ type, subject, tags? }`: whether a use like this one
 * would be charged for, asked before it's made, when nobody knows yet how much
 * it'll use. A price rule that names it (`use`) says so first, as it will when
 * the use is saved: the one installed first, then in its plugin's own order. A
 * price of 0 is nothing; a formula is taken for a charge, and a rule that also
 * looks at the event (`where`) is judged by the use alone, since there's no
 * event yet. With no rule, the app's prices say. Internal: whoever keeps an
 * org's limits asks. Only reads, so it isn't recorded.
 */
import { defineAction, type Filter, matches } from "../../../runtime/mod.ts";
import { asksNothing, chargesOf } from "../lib/rate.ts";

/** What it reads of a price rule. */
type Rule = { use?: Filter; price?: unknown };

export default defineAction({
  description: "Whether a use like this one would be charged for",
  record: false,
  run: async (ctx, use: {
    type: string;
    subject: string;
    tags?: Record<string, string>;
  }): Promise<{ charged: boolean }> => {
    // An app without plugins may have no rules to read.
    const rules = ctx.describe().collections.priceRule
      ? await ctx.as().db.collection<Rule>("priceRule").find(
        { use: { $exists: true } },
        { sort: { installedAt: 1, install: 1, order: 1 } },
      )
      : [];
    const rule = rules.find((one) => matches(use, one.use));
    if (rule?.price !== undefined) return { charged: rule.price !== 0 };
    const at = new Date().toISOString();
    return { charged: !asksNothing(await chargesOf(ctx), use.subject, at) };
  },
});
