/**
 * Usage's web front end: where the app serves many orgs, the org page's
 * Usage section (the web shell's `orgSettings`): what was spent in the
 * billing month, against the budget and the credits left (`billing.state`,
 * when the credits feature is there) and the same point of the month
 * before; day by day and ranked by kind, space, person, agent or model;
 * and what was done (turns, computers' sessions, apps' days). Its owners,
 * admins and finance see everyone's (`usage.org`, `usage.activity`); anyone
 * else, their own; platform staff, what it cost and the margin too. Add it beside
 * the web shell, where the browser draws.
 */
import type { Feature } from "../../runtime/mod.ts";

export default {
  requires: ["usage", "web-shell"],
} satisfies Partial<Feature>;
