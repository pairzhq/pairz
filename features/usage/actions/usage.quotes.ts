/**
 * `usage.quotes` `{ uses }`: `usage.quote` for many, the prices asked once.
 * Answers each one's `price` (null when nothing prices it), in order. For
 * trusted code showing many prices (the models on offer).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { chargesOf, nonzero, rate } from "../lib/rate.ts";

export default defineAction({
  description: "What many uses would be charged now, without recording them",
  record: false,
  run: async (ctx, input: {
    uses: {
      meter: string;
      subject: string;
      catalog?: string;
      quantities: Record<string, number>;
    }[];
  }) => {
    const at = new Date().toISOString();
    const charges = await chargesOf(ctx) ?? {};
    return await Promise.all(input.uses.map(async (use) => {
      const rated = await rate(ctx, {
        meter: use.meter,
        subject: use.subject,
        ...(use.catalog ? { catalog: use.catalog } : {}),
        quantities: nonzero(use.quantities),
        at,
      }, charges);
      return rated.price ?? null;
    }));
  },
});
