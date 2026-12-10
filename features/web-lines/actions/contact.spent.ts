/**
 * `contact.spent` `{ line, contact?, price }`: a web line's visitor's model
 * call charged against the line's budget for the day (UTC), in memory (see
 * lib/budget.ts), the visitor's hold gone with it; `{ line, contact?,
 * unpriced }`: use nothing priced (its model), which closes the line for the
 * day (`closed`: this closed it). Its listener on the models feature's
 * `modelUse` calls it (resources/modelUse.ts); nobody outside may.
 */
import { defineAction, invalid } from "../../../runtime/mod.ts";
import type { Rate } from "../collections/contact_rate.ts";
import { charge, close, type Day } from "../lib/budget.ts";

export default defineAction({
  description: "Charges a web line's visitor's model call against its budget, or closes the day",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 60
     */
    line: string;
    /** @maxLength 100 */
    contact?: string;
    /** @minimum 0 */
    price?: number;
    /** @maxLength 200 */
    unpriced?: string;
  }) => {
    const rates = ctx.as().db.collection<Rate & Day>("contact_rate");
    if (input.unpriced !== undefined) {
      return { closed: await close(rates, input.line, input.unpriced) };
    }
    if (input.price === undefined) throw invalid("A price, or what was unpriced.");
    await charge(rates, input.line, input.contact, input.price);
    return {};
  },
});
