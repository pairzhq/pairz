/** Answering an invitation: whom it's to, and who may take it back. */
import type { Context } from "../../../runtime/mod.ts";
import type { Invitation } from "../collections/invitation.ts";
import { may } from "./can.ts";

export const refused = (code: string, message: string) =>
  Object.assign(new Error(message), { code });

/** The email the caller signed in with. */
const emailOf = async (ctx: Context) =>
  (await ctx.call<{ email: string | null }>("person.email", { person: ctx.actor!.id })).email;

/** The invitation, if it's to the caller's email, or the caller manages its space. */
export async function answerable(
  ctx: Context,
  id: string,
): Promise<Invitation & { mine: boolean }> {
  const found = await ctx.as().db.collection<Invitation>("invitation").findOne({ _id: id });
  if (found) {
    if (found.email === await emailOf(ctx)) return { ...found, mine: true };
    if (await may(ctx, "manage", found.space)) return { ...found, mine: false };
  }
  throw refused("forbidden", "No such invitation for you.");
}
