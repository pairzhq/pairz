/**
 * What a web line's visitors cost, for its `budget`: the web lines' listener
 * on the models feature's `modelUse`, told every model call's use in the job
 * that made it, and asked before each (`may`). A call made for a web line's
 * visitor (the turn working for it, a transcription of what it sent) on a
 * line with a budget:
 *
 * - before it's made, is refused once the line's day is spent (or closed):
 *   a turn's tool loop stops there (`contact.budget`);
 * - once made, is priced as the usage feature prices it (`usage.quote`) and
 *   charged to the line's day, the visitor's hold with it (`contact.spent`).
 *   Use nothing prices (the books have no price for its model, or pricing
 *   failed) closes the line for the day, said in the log as it does: a
 *   budget that can't be counted holds nothing.
 *
 * Nothing else is looked at.
 */
import { failure, grant, principalOf } from "../../../runtime/mod.ts";
import type { ModelUse, UseContext, UseListener } from "../../models/contract.ts";
import { BUDGET } from "../lib/budget.ts";
import { siteOf } from "../lib/lines.ts";

/**
 * The budgeted line a call is made for, and its visitor: none for anyone else.
 * Pricing and charging what a visitor used is the line's own bookkeeping, not
 * something the visitor asks for: done as its grant (`web.budget`) where the
 * call is a job's.
 */
function budgeted(ctx: UseContext) {
  const visitor = principalOf(ctx.actor);
  if (visitor?.kind !== "contact" || typeof visitor.web !== "string" || !ctx.call) return;
  const line = siteOf(ctx, visitor.web);
  const books = ctx.as?.(grant("web.budget")).call ?? ctx.call;
  return line?.budget ? { line: line.name, contact: visitor.id, call: books } : undefined;
}

async function used(ctx: UseContext, use: ModelUse): Promise<void> {
  // Nothing said how much a call that failed used: nothing to charge.
  if (use.failed) return;
  const on = budgeted(ctx);
  if (!on) return;
  const price = await on.call<{ price: number | null }>("usage.quote", {
    type: use.type,
    subject: use.subject,
    ...(use.catalog ? { catalog: use.catalog } : {}),
    quantities: Object.fromEntries(
      Object.entries(use.quantities).filter(([, n]) => typeof n === "number"),
    ),
  }).then(({ price }) => price, () => null);
  if (typeof price === "number" && Number.isFinite(price) && price >= 0) {
    await on.call("contact.spent", { line: on.line, contact: on.contact, price });
    return;
  }
  const { closed } = await on.call<{ closed?: boolean }>("contact.spent", {
    line: on.line,
    contact: on.contact,
    unpriced: use.subject,
  });
  if (closed) {
    console.error(
      `web.${on.line}: what its visitors used (${use.subject}) has no price, so its ` +
        "budget can't be kept: the line takes no more messages today. Price the model " +
        "(the usage feature's price resource, or its catalog).",
    );
  }
}

async function may(ctx: UseContext): Promise<void> {
  const on = budgeted(ctx);
  if (!on) return;
  const { left } = await on.call<{ left: boolean }>("contact.budget", { line: on.line });
  if (!left) throw failure("too_many", BUDGET.spent, { public: true });
}

const visitorsSpend: UseListener = { used, may };

export default { webLines: visitorsSpend };
