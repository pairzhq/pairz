/**
 * Credits: what an org has to spend, and the check that stops it at its limit.
 * Built on what events say was used (the usage feature), whose prices it counts.
 *
 * - **The org pays.** Its plan (`billingPlan`), credits (`credit`) and payments
 *   (`payment`) are its own rows. A plan's terms are data, so a contract is a
 *   record, not code. Nothing asks a payment provider what an org has.
 * - **Balance:** credits less what was charged since its plan began,
 *   walked day by day (lib/walk.ts), so usage from before never counts, and
 *   credits lapse on their day. Own keys and subscriptions are charged nothing.
 * - **The check** (`billing.check`, named by the `spending` resource, which
 *   whatever spends reads): what's left of the balance and the budget is kept
 *   in the owner's memory, so asking costs no database read, and what each saved
 *   event charged comes off it (`billing.charged`). Memory can only say yes:
 *   before anyone's stopped, it's worked out again from what's kept.
 * - **By hand now, by provider later:** staff change plans, give credits, waive
 *   and record payments (`billing.setPlan`, `billing.grant`, `billing.waive`,
 *   `billing.pay`); a provider's webhook calls
 *   `billing.apply` with its own event id, which lands in the same place.
 * - **At zero,** nothing that costs money starts, whatever its price: agents'
 *   models, images, searches, summaries, memory notes, transcription and
 *   embeddings. What was finished meanwhile is recorded and owed, and the
 *   next credits pay it first. An org's own key and a person's own plan go on.
 * - **What nobody is charged for** (a price of 0 on what costs something) can
 *   have a limit a month (`uncharged`), one for the org, at cost. When it's
 *   reached, only that stops.
 * - **`enforce`** off: nothing starts and nobody's stopped; staff can prepare.
 * - **Who a plan is for** (`for`: personal or team orgs): an org of the other
 *   kind isn't offered it and can't be moved to it, by anyone. A plan can name
 *   the model tier its agents use while the org hasn't chosen one (`models`,
 *   read through `billing.tier`, the `planTier` resource); what credits it
 *   gives, through `billing.credits` (`planCredits`), for pages that say how
 *   far they go.
 *
 *   features: [models, usage, credits, …]
 *   resources: {
 *     billing: {
 *       plans: { team: { title: "Team", credits: { perSeat: 10 }, for: "team", models: "advanced" } },
 *     },
 *   }
 */
import type { Feature } from "pairz";

export default { requires: ["usage"] } satisfies Partial<Feature>;
