/** Deciding on a request to join a space: its managers' to grant or deny. */
import { type Context, forbidden } from "../../../runtime/mod.ts";
import type { Request } from "../collections/request.ts";
import { must } from "./can.ts";

/** The request, if the caller manages its space. */
export async function decide(ctx: Context, id: string): Promise<Request> {
  const system = ctx.as();
  const found = await system.db.collection<Request>("request").findOne({ _id: id });
  if (!found) throw forbidden(`No request "${id}".`);
  await must(ctx, "manage", found.space, `You don't manage "${found.space}".`);
  return found;
}
