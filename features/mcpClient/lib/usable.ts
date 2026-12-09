/**
 * Whether the caller may use a connection: its person (or an agent working for
 * them), anyone in the space once shared; an agent only where it's connected,
 * and not one it's off for.
 */
import { type Context, personOf } from "../../../runtime/mod.ts";
import { may } from "../../access/spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";

export async function usable(ctx: Context, doc: Connection): Promise<boolean> {
  const actor = ctx.actor;
  const person = personOf(actor);
  if (!actor || !person) return false;
  if (actor.kind === "agent" && (ctx.in !== doc.in || doc.off?.includes(actor.id))) return false;
  if (doc.person === person) return await may(ctx, "read", doc.in);
  return !!doc.shared && await may(ctx, "read", doc.in);
}
