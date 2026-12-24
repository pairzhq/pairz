/** A use rated, and put on the event of the work that made it (`ctx.use`). */
import type { Context, Use } from "../../../runtime/mod.ts";
import { nonzero, rate } from "./rate.ts";

/** What using reaches: the resources that rate it, and the job that keeps it, when there's one. */
export type UseContext = Pick<Context, "resources"> & {
  call?: Context["call"];
  use?: Context["use"];
  metrics?: Context["metrics"];
};

/**
 * Rates a use with the app's books and says it was used (`ctx.use`, which adds whose it was, and
 * when): `await use(ctx, { type: "search", subject: "serper", quantities: { queries: 1 } })`. Its
 * cost and price are counted as metrics too. One that failed with nothing said of how much it used
 * is kept as that: no quantities, and no charge.
 */
export async function use(ctx: UseContext, given: Use): Promise<void> {
  // A plain call outside a job has no event to keep it on.
  if (!ctx.use) return;
  const at = given.at ?? new Date().toISOString();
  const quantities = nonzero(given.quantities);
  if (given.failed && !Object.keys(quantities).length) {
    ctx.use({ ...given, quantities, at });
    return;
  }
  const rated = await rate(ctx, { ...given, quantities, at });
  ctx.use({ ...given, quantities, ...rated, at });
  // What it cost and what it's charged, as metrics too (for dashboards, not invoices).
  const attributes = { type: given.type, subject: given.subject };
  if (rated.cost) {
    ctx.metrics?.counter("pairz.usage.cost", { unit: "USD", description: "Cost of uses" })
      .add(rated.cost, attributes);
  }
  if (rated.price) {
    ctx.metrics?.counter("pairz.usage.price", { unit: "USD", description: "Price of uses" })
      .add(rated.price, attributes);
  }
}
