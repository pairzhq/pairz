/**
 * Whether the caller may use a connection: its person (or an agent working
 * for them), or anyone in its space once its space's manager shared it (a
 * service account); an agent only where it's connected, and not one it's off
 * for. One to an org's server is its person's alone, in any space, while
 * they're in the org but not a guest. Its catalog entry must be approved, at
 * the address it was connected at, and a space's servers not `off`
 * (lib/catalog.ts); one from before the catalog, only the last.
 */
import { type Context, personOf } from "../../../runtime/mod.ts";
import { may } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import { open, servers } from "./catalog.ts";
import { inTheOrg, ORG, policyOf } from "./policy.ts";

/** `entry`: the connection's, when the caller has it already (`null`: it has none). */
export async function usable(
  ctx: Context,
  doc: Connection,
  entry?: Server | null,
): Promise<boolean> {
  const actor = ctx.actor;
  const person = personOf(actor);
  if (!actor || !person) return false;
  if (actor.kind === "agent" && doc.off?.includes(actor.id)) return false;
  if (doc.server) {
    if (entry === undefined) entry = await servers(ctx).findOne({ _id: doc.server });
    if (!await open(ctx, entry) || entry!.url !== doc.url) return false;
  } else if (await policyOf(ctx) === "off") return false;
  if (doc.in === ORG) return doc.person === person && await inTheOrg(ctx);
  if (actor.kind === "agent" && ctx.in !== doc.in) return false;
  if (doc.person !== person && !doc.shared) return false;
  return await may(ctx, "read", doc.in);
}
