/** A connection of the caller's own, or `not_found`: what Actions on one connection act on. */
import { type Context, failure, personOf } from "../../../runtime/mod.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { connections } from "./session.ts";

export async function own(ctx: Context, id: string): Promise<Connection> {
  const doc = await connections(ctx).findOne({ _id: id });
  if (!doc || doc.person !== personOf(ctx.actor)) {
    throw failure("not_found", "No such connection of yours", { public: true });
  }
  return doc;
}
