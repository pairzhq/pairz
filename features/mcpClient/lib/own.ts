/** A connection of the caller's own, or `not_found`: what Actions on one connection act on. */
import { type Context, failure, personOf } from "../../../runtime/mod.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { connections } from "./session.ts";
import { usable } from "./usable.ts";

export async function own(ctx: Context, id: string): Promise<Connection> {
  const doc = await connections(ctx).findOne({ _id: id });
  if (!doc || doc.person !== personOf(ctx.actor)) {
    throw failure("not_found", "No such connection of yours", { public: true });
  }
  return doc;
}

/** One that may reach its server now (lib/usable.ts): its entry approved, at its address. */
export async function ready(ctx: Context, id: string): Promise<Connection> {
  const doc = await own(ctx, id);
  if (!await usable(ctx, doc)) {
    throw failure("mcp_closed", "That server isn't approved for use here now", { public: true });
  }
  return doc;
}
