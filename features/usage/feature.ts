/**
 * What was used, what it cost, and what to charge for it: rating, totals,
 * rollups and corrections. Uses live on the events of the work that made
 * them (`Event.usage`), and nowhere else.
 *
 * - **Uses** are said by the code that makes them, in its own job (`ctx.use`:
 *   no round trip of its own, kept even if the work fails). Every model call
 *   is on its own: usage plugs into the models feature's `modelUse`. An app
 *   says its own (a to-do app's API calls) with `use(ctx, { type, subject,
 *   quantities })`, which rates it first.
 * - **Reading them:** the `usage` collection, a document each, which nothing
 *   writes.
 * - **Rating** happens as a use is said, so an entry keeps what applied:
 *   - its **cost** comes from `resources.cost` (the app's rates: negotiated,
 *     a subscription at 0, a terminal's seconds), else from the models.dev
 *     catalog for models it knows;
 *   - its **price** (what the app charges) is its cost (a margin of 0) unless
 *     `resources.price` says: rates of its own, or a gross `margin` on the
 *     cost (`{ "*": { margin: 0.2 } }`; 0.9 is ten times the cost);
 *   - each is kept by part (input, cached, cacheWrite, output, reasoning,
 *     seconds…), with what caching saved;
 *   - a use nothing prices is kept all the same, and flagged `unpriced`;
 *   - a call that failed or was stopped before its provider said what it used
 *     is kept as `failed`, with no quantities and no charge.
 * - **Who sees what:** people see prices (what they're charged); costs, and
 *   so margins, only platform staff and the system.
 * - **Totals** by any field or tag: `runtime.query("usage.totals", { filter, by })`,
 *   and by category (agents, computers, apps: what a use's type is, see
 *   lib/categories.ts). Whole closed days come from rollups
 *   (`usage.close`, scheduled daily), the rest from the events, with the
 *   same result.
 * - **Quotes** (`usage.quote`): what a use would be charged now, rated the
 *   same way and recorded nowhere, for showing prices before use.
 * - **A use on an org's own key** (`paid: "own-key"`) costs the app nothing and
 *   is charged nothing; what it used is kept all the same.
 * - **What's recorded never changes.** New rates apply to new uses. A refund,
 *   or a cost put right (`usage.correct`, for platform staff), is an entry of
 *   its own on a `usage.corrected` event, once per use, and totals follow.
 * - **Across an org** (where the app serves many): `usage.org` (totals, with
 *   names for what they're grouped by) and `usage.activity` (what was done,
 *   newest first: turns, computers' sessions, apps' days) give its owners,
 *   admins and finance everyone's, and anyone else their own, at their
 *   price (cost too for staff). Its web front end (`usageWeb`) is the org page's
 *   Usage section.
 * - **Names** for what tags point to (a space, a conversation, a computer)
 *   come from whoever owns it: the `usageNames` resource kind (a tag, the
 *   collection and the field naming it; see lib/names.ts), read as the
 *   caller. A tag nobody names shows as its id.
 *
 * Rates are keyed by subject (`"openai/gpt-6.1-sol"`), then by provider
 * (`"chatgpt/*"`), then the catalog, then `"*"`. A rate prices units per
 * `per` (1,000,000 by default, as models.dev prices tokens; `per: 1` or `60`
 * for seconds), and a list of rates with `since` dates applies each from its
 * date.
 */
import type { Feature } from "../../runtime/mod.ts";
import { nameProblem } from "./lib/names.ts";
import { rollupsOf } from "./lib/settings.ts";

export default {
  check(merged) {
    for (const dimension of rollupsOf(merged).dimensions) {
      if (!/^(tags\.[^.]+|catalog)$/.test(dimension)) {
        throw new Error(`rollup dimension "${dimension}" is not tags.<name> or catalog`);
      }
    }
    for (const [key, naming] of Object.entries(merged.resources.usageNames ?? {})) {
      const problem = nameProblem(key, naming);
      if (problem) throw new Error(problem);
    }
  },
} satisfies Partial<Feature>;
