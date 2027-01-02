/**
 * The authorization common to discovery and use, including when a turn
 * resumes: the caller is the connection's person (or an agent on their turn),
 * or, for one a space's manager lent there (a service account), anyone working
 * in that space; and the integration is used where the work is: every space
 * there sees it, or it's in the person's Personal space (catalog.ts's
 * `visible`). An agent not one it's off for. An
 * integration nobody signs in to (`none`) has no connection: `usableServer`
 * says who uses its entry, the same way.
 *
 * Work an event started (`byEvent`: a card moved into a column) uses only what's
 * the space's or the org's: one account a space's manager shared, or an
 * integration nobody signs in to. Whoever moved the card isn't whose sign-in
 * it would be, so no person's own is used, wherever it was installed.
 */
import { byEvent, type Context, matches, personOf } from "../../../runtime/mod.ts";
import { listOf, may, usedIn } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import { modeOf, open, servers, visible } from "./catalog.ts";
import { policyOf } from "./policy.ts";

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
  // Someone else's: only one lent where the work is.
  if (personOf(actor) !== doc.person && !(ctx.in && await lentAt(ctx, doc, ctx.in))) return false;
  if (actor.kind === "agent" && (!ctx.in || doc.off?.includes(actor.id))) return false;
  // Do not let a still-live turn use credentials after losing access to where it works.
  if (ctx.in && !await may(ctx, "write", ctx.in)) return false;
  if (!doc.server) return await policyOf(ctx) !== "off" && await visible(ctx, doc);
  if (entry === undefined) entry = await servers(ctx).findOne({ _id: doc.server });
  return !!entry && entry.url === doc.url && await open(ctx, entry) && await visible(ctx, entry);
}

/** Whether a connection is lent at a place: in every space there. */
export const lentAt = async (ctx: Context, doc: Connection, place: string): Promise<boolean> =>
  !!doc.shared && matches(doc, usedIn(await listOf(place, ctx.as())));

/**
 * Whether the caller uses an entry nobody signs in to (`none`), with no
 * connection: checked, approved (its spaces' servers not off), and used where
 * the work is.
 */
export async function usableServer(
  ctx: Context,
  entry: Server | null | undefined,
): Promise<boolean> {
  const actor = ctx.actor;
  if (!entry || !actor || (actor.kind !== "person" && actor.kind !== "agent")) return false;
  if (modeOf(entry) !== "none" || !entry.listed || entry.problem) return false;
  if (actor.kind === "agent" && !ctx.in) return false;
  if (ctx.in && !await may(ctx, "write", ctx.in)) return false;
  return await open(ctx, entry) && await visible(ctx, entry);
}
