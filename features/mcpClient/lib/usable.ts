/**
 * The authorization common to discovery and use, including when a turn
 * resumes: the caller is the connection's person (or an agent on their turn),
 * or, for one its space's manager shared (a service account), anyone working
 * in that space; for an integration nobody signs in to (`none`), anyone it's
 * installed for: the org's, anyone in the org, in any space. An agent only
 * where it works, and not one it's off for.
 */
import { type Context, personOf } from "../../../runtime/mod.ts";
import { may } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import { modeOf, open, servers, visible } from "./catalog.ts";
import { inTheOrg, ORG, policyOf, SELF } from "./policy.ts";

/** `entry`: the connection's, when the caller has it already (`null`: missing). */
export async function usable(
  ctx: Context,
  doc: Connection,
  entry?: Server | null,
): Promise<boolean> {
  const actor = ctx.actor;
  if (!actor || (actor.kind !== "person" && actor.kind !== "agent")) return false;
  // Someone else's: only one its space's manager shared, and only in that space; or
  // one with no sign-in the org installed for everyone, in any of its spaces.
  if (personOf(actor) !== doc.person) {
    if (!doc.shared || doc.in === SELF) return false;
    if (doc.in === ORG || ctx.in !== doc.in) {
      if (doc.in !== ORG || !doc.server) return false;
      if (entry === undefined) entry = await servers(ctx).findOne({ _id: doc.server });
      if (!entry || modeOf(entry) !== "none") return false;
    }
  }
  if (actor.kind === "agent" && (!ctx.in || doc.off?.includes(actor.id))) return false;
  // Do not let a still-live turn use credentials after losing access to where it works.
  if (ctx.in && !await may(ctx, "write", ctx.in)) return false;
  if (doc.server) {
    if (entry === undefined) entry = await servers(ctx).findOne({ _id: doc.server });
    if (!entry || entry.in !== doc.in || entry.url !== doc.url || !await open(ctx, entry)) {
      return false;
    }
    if (doc.in === SELF) return await visible(ctx, entry);
  } else if (doc.in === SELF || await policyOf(ctx) === "off") return false;
  if (doc.in === ORG) return await inTheOrg(ctx);
  if (actor.kind === "agent" && ctx.in !== doc.in) return false;
  return await may(ctx, "read", doc.in);
}
