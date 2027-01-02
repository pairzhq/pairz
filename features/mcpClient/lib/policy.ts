/**
 * Who decides which servers a space's agents may reach. The org's owners and
 * admins add those all spaces see: every member may connect them, in any
 * space; guests, those marked for them. Any other, who manages the spaces that see it installs,
 * under the org's policy (`spaces`):
 * `allowed`, `approval` (the default: one waits, `pending`, for an owner or
 * admin) or `off` (none: the tools of those already there stop). Personal
 * spaces are spaces like any other.
 */
import { type Context, type Filter, personOf } from "../../../runtime/mod.ts";
import { ORG, orgRoleOf, personalOf, runsOrg, seenIn } from "../../spaces/contract.ts";
import type { McpSpacesPolicy } from "../contract.ts";

/** All but what's in others' Personal spaces: whoever runs the org doesn't see that either. */
export const notOthers = (person: string | undefined): Filter => ({
  $or: [{ in: seenIn(ORG) }, ...(person ? [{ in: personalOf(person) }] : [])],
});

const POLICY = "org";

export const policies = (ctx: Context) =>
  ctx.as().db.collection<{ _id: string; spaces: McpSpacesPolicy }>("mcpPolicy");

/**
 * The org's policy for its spaces' servers. Until its owners or admins say
 * otherwise, `approval`; but only where someone can give it: an org nobody
 * runs (or an app without orgs) is `allowed`.
 */
export async function policyOf(ctx: Context): Promise<McpSpacesPolicy> {
  const set = (await policies(ctx).findOne({ _id: POLICY }))?.spaces;
  if (set) return set;
  const approver = await ctx.as().db.collection("member").findOne({
    space: ORG,
    role: { $in: ["owner", "admin"] },
  });
  return approver ? "approval" : "allowed";
}

export const setPolicy = (ctx: Context, spaces: McpSpacesPolicy) =>
  policies(ctx).updateOne({ _id: POLICY }, { $set: { spaces } }, { upsert: true });

/** The org role of whom the work is for (an agent's, its person's): its reach stops at its space. */
export const roleOf = (ctx: Context) => {
  const person = personOf(ctx.actor);
  return person ? orgRoleOf({ kind: "person", id: person }, ctx.as()) : Promise.resolve(undefined);
};

/** Whether whom the work is for runs the org (an owner, an admin), or is staff. */
export const runsTheOrg = async (ctx: Context) =>
  ctx.actor?.staff === true || runsOrg(await roleOf(ctx));
