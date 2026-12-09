/**
 * `stripe.seats` `{}`: each day (its schedule), brings an active
 * subscription's seats to the org's people, less those waived.
 */
import { defineAction } from "pairz";
import { billableSeats, type Plan } from "../../../credits/contract.ts";
import { stripeCall } from "../lib/api.ts";
import { settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "Brings a subscription's seats to the org's people, each day",
  run: async (ctx, _input: Record<string, never>) => {
    const set = settingsOf(ctx);
    const plan = await ctx.as().db.collection<{
      subscription?: string;
      seller?: string;
      status?: string;
      seats?: number;
      waived?: { seats?: { people?: string[] } };
    }>("billingPlan").findOne({ _id: "plan" });
    if (!plan?.subscription || plan.status !== "active" || !plan.seller) return {};
    const seller = set.sellers[plan.seller];
    if (!seller) return {};
    const people = await ctx.as().call<number>("org.seats", {}).catch(() => 1);
    const seats = billableSeats(
      plan as Pick<Plan, "seats" | "waived">,
      people,
      new Date().toISOString(),
    );
    // Every seat waived: staff decide what happens to its subscription.
    if (!seats) return {};
    const key = { key: seller.key, fetch: ctx.fetch };
    const subscription = await stripeCall<{
      items: { data: { id: string; quantity: number }[] };
    }>(key, "GET", `/v1/subscriptions/${plan.subscription}`);
    const item = subscription.items.data[0];
    if (!item || item.quantity === seats) return {};
    await stripeCall(key, "POST", `/v1/subscription_items/${item.id}`, { quantity: seats });
    return { seats };
  },
});
