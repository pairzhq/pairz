/**
 * `contact.budget` `{ line }`: whether a web line's visitors' turns may make
 * another call today (`left`), against its budget for the day (UTC), in
 * memory (see lib/budget.ts). Its listener on the models feature's
 * `modelUse` asks it (resources/modelUse.ts); nobody outside may.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Rate } from "../collections/contact_rate.ts";
import { type Day, left } from "../lib/budget.ts";
import { siteOf } from "../lib/lines.ts";

export default defineAction({
  description: "Whether a web line's visitors may still spend today",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 60
     */
    line: string;
  }): Promise<{ left: boolean }> => {
    const line = siteOf(ctx, input.line);
    if (!line?.budget) return { left: true };
    const rates = ctx.as().db.collection<Rate & Day>("contact_rate");
    return { left: await left(rates, { name: line.name, budget: line.budget }) };
  },
});
