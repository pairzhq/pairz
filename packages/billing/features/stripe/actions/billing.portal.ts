/**
 * `billing.portal` `{}`: a page of Stripe's where the org's owners and admins
 * manage what's being paid: card, invoices, cancelling. It answers `{ url }`.
 */
import { defineAction, failure, inPerson } from "pairz";
import { stripeCall } from "../lib/api.ts";
import { fresh, planOf, runsIt } from "../lib/pay.ts";
import { sellerFor, settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "A page where the org manages what it pays: card, invoices, cancelling",
  record: false,
  allow: inPerson,
  run: async (ctx, _input: Record<string, never>) => {
    await runsIt(ctx);
    const set = settingsOf(ctx);
    const plan = fresh(set, await planOf(ctx));
    const chosen = sellerFor(set, plan.seller);
    if (!chosen || !plan.customer) {
      throw failure("not_paying", "There's nothing to manage yet: nothing has been paid.");
    }
    const { url } = await stripeCall<{ url: string }>(
      { key: chosen[1].key, fetch: ctx.fetch },
      "POST",
      "/v1/billing_portal/sessions",
      {
        customer: plan.customer,
        return_url: `${set.url}/org?tab=billing`,
        ...(chosen[1].portal ? { configuration: chosen[1].portal } : {}),
      },
    );
    return { url };
  },
});
