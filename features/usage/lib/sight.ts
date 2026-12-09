/**
 * Who sees an org's usage: its owners, admins and finance, and platform
 * staff, see everyone's (after asking the org who's calling: spaces'
 * `org.me`); anyone else, their own.
 */
import { type Context, type Filter, forbidden, personOf } from "../../../runtime/mod.ts";
import { seesOrgUsage } from "../../access/spaces/contract.ts";

/**
 * What the caller sees: everyone's (`all`) when they see the org's (an owner,
 * an admin or finance there, or platform staff), and costs only as staff.
 * Anyone else sees their own: `mine` is the filter that keeps them to it.
 */
export async function sight(
  ctx: Context,
): Promise<{ all: boolean; costs: boolean; mine: Filter }> {
  const me = await ctx.call<{ role?: string | null; staff?: boolean }>("org.me", {})
    // An app without org roles has nobody who runs one.
    .catch(() => undefined);
  const staff = me?.staff === true;
  const all = staff || seesOrgUsage(me?.role);
  const person = personOf(ctx.actor);
  if (!all && !person) throw forbidden("Only people see usage.");
  return { all, costs: staff, mine: all ? {} : { "tags.person": person! } };
}
