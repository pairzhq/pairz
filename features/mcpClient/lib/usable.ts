/**
 * The authorization common to discovery and use, including when a turn
 * resumes: the caller is the connection's person (or an agent on their turn),
 * or, for one its space's manager shared (a service account), anyone working
 * in that space. An agent only where it works, and not one it's off for. An
 * integration nobody signs in to (`none`) has no connection: `usableServer`
 * says who uses its entry, the same way.
 *
 * Work an event started (`byEvent`: a card moved into a column) uses only what's
 * the space's or the org's: one account a space's manager shared, or an
 * integration nobody signs in to. Whoever moved the card isn't whose sign-in
 * it would be, so no person's own is used, wherever it was installed.
 */
import { byEvent, type Context, personOf } from "../../../runtime/mod.ts";
import { may } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import { modeOf, open, servers, visible } from "./catalog.ts";
import { inTheOrg, ORG, policyOf, SELF } from "./policy.ts";

/** Which integration a connection is to: its catalog entry, or itself (one from before the catalog). */
export const appOf = (doc: Connection): string => doc.server ?? doc._id;

/** `entry`: the connection's, when the caller has it already (`null`: missing). */
export async function usable(
  ctx: Context,
  doc: Connection,
  entry?: Server | null,
): Promise<boolean> {
  const actor = ctx.actor;
  if (!actor || (actor.kind !== "person" && actor.kind !== "agent")) return false;
  if (byEvent(actor) && !doc.shared) return false;
  // Someone else's: only one its space's manager shared, and only in that space.
  if (personOf(actor) !== doc.person) {
    const lent = doc.shared && doc.in !== ORG && doc.in !== SELF && ctx.in === doc.in;
    if (!lent) return false;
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

/**
 * Whether the caller uses an entry nobody signs in to (`none`), with no
 * connection: checked, approved (its spaces' servers not off), and for them:
 * their own, the org's (in the org, not a guest), or a space's (an agent there).
 */
export async function usableServer(
  ctx: Context,
  entry: Server | null | undefined,
): Promise<boolean> {
  const actor = ctx.actor;
  if (!entry || !actor || (actor.kind !== "person" && actor.kind !== "agent")) return false;
  if (modeOf(entry) !== "none" || !entry.listed || entry.problem) return false;
  if (actor.kind === "agent" && (!ctx.in || entry.off?.includes(actor.id))) return false;
  if (ctx.in && !await may(ctx, "write", ctx.in)) return false;
  if (!await open(ctx, entry)) return false;
  if (entry.in === SELF) return entry.by === personOf(actor) && !byEvent(actor);
  if (entry.in === ORG) return await inTheOrg(ctx);
  if (actor.kind === "agent" && ctx.in !== entry.in) return false;
  return await may(ctx, "read", entry.in);
}
