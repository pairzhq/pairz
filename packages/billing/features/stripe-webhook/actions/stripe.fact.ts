/**
 * `stripe.fact` `{ seller, event }`: what an event Stripe sent (its
 * signature already checked, by the webhook's route) comes to for an org, as
 * facts for `billing.apply`: `{ fact }`, or `{ fact: null }` when it isn't
 * ours (another product on the account) or keeps nothing. Money refunded or
 * disputed says only its charge, so what that charge paid for is asked of
 * Stripe (through `ctx.fetch`): the checkout credits were bought in, or the
 * plan's invoice, whose subscription names the org. The seller's key may read
 * charges, checkout sessions and invoices. The plan an org goes back
 * to when its subscription ends is `billing.start` ("free" unless the app
 * says). The system's, and unrecorded: its input is Stripe's event, and what
 * it comes to lands in the org, as `billing.apply`, under the event's id.
 */
import { defineAction, invalid } from "pairz";
import { settingsOf, stripeCall } from "../../stripe/contract.ts";
import { type Fact, factOf, factOfMoved, movedBy, type Paid } from "../lib/events.ts";

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;
type Ask = (path: string, params?: Record<string, unknown>) => Promise<Any>;

/** What a charge paid for: credits' charges carry their own metadata; any other may be a plan's. */
async function paidBy(charge: Any, ask: Ask): Promise<Paid> {
  const intent = charge.payment_intent?.id ?? charge.payment_intent;
  if (!intent) return {};
  if (charge.metadata?.org) {
    const { data } = await ask("/v1/checkout/sessions", { payment_intent: intent, limit: 1 });
    return { session: data?.[0] };
  }
  const { data } = await ask("/v1/invoice_payments", {
    payment: { type: "payment_intent", payment_intent: intent },
    limit: 1,
  });
  const invoice = data?.[0]?.invoice;
  return invoice ? { invoice: await ask(`/v1/invoices/${invoice?.id ?? invoice}`) } : {};
}

export default defineAction({
  description: "What a Stripe event comes to for an org: facts for billing.apply, or none",
  record: false,
  run: async (
    ctx,
    input: { seller: string; event: Record<string, unknown> },
  ): Promise<{ fact: Fact | null }> => {
    const seller = settingsOf(ctx).sellers[input.seller];
    if (!seller) throw invalid(`No seller "${input.seller}"`);
    // deno-lint-ignore no-explicit-any
    const event = input.event as any;
    const named = { name: input.seller, ...(seller.rate ? { rate: seller.rate } : {}) };
    const start = (ctx.resources.billing as { start?: string } | undefined)?.start ?? "free";
    const moved = movedBy(event);
    if (moved) {
      const ask: Ask = (path, params) =>
        stripeCall({ key: seller.key, fetch: ctx.fetch }, "GET", path, params);
      const charge = typeof moved.charge === "string"
        ? await ask(`/v1/charges/${moved.charge}`)
        : moved.charge;
      return { fact: factOfMoved({ ...moved, charge }, await paidBy(charge, ask), named) };
    }
    return { fact: factOf(event, named, start) };
  },
});
