/**
 * Staff's Actions (`org.list`, `org.suspend`, `org.rename`, `org.place`,
 * `org.delete`, `code.list`, `code.create`, `code.revoke`, `partner.list`,
 * `partner.create`, `partner.change`, `partner.end`, `payout.list`,
 * `payout.approve`, `payout.check`, `payout.settle`, `pluginVersion.list`,
 * `pluginVersion.approve`, `pluginVersion.withdraw`): who may ask.
 * Staff's console calls them from the page, over the directory's REST API, as
 * the staff member signed in; trusted code (the directory's own, an org's
 * runtime, tests) calls them as the system, as before.
 *
 * Platform staff are people, by their sign-in or the email they verified:
 * those the app lists (`directory.staff`) and those kept (the `staff`
 * collection). An `allow` reads the caller's data (`ctx.db`), not the app's
 * settings, so it lets in a person signed in at the directory, in person
 * (`atDirectory`), and the Action refuses one who isn't staff before it does
 * anything (`staffCaller`).
 */
import { type Actor, type Context, failure, inPerson, throughFront } from "pairz";
import { isStaff } from "./settings.ts";

/**
 * Staff's Actions' `allow`: a person themselves (never a key, an agent or a
 * routine), signed in at the directory, not by an app's front.
 */
export const atDirectory = (actor: Actor): boolean => inPerson(actor) && !throughFront(actor);

/**
 * The staff member asking, or undefined when trusted code calls. A person who
 * isn't platform staff is refused (`forbidden`).
 */
export async function staffCaller(ctx: Context): Promise<string | undefined> {
  if (ctx.actor?.kind !== "person") return undefined;
  const person = ctx.actor.id;
  // The email their sign-in verified: identity's, which shows each person their own.
  const me = await ctx.db.collection("person").findOne({ _id: person });
  const email = typeof me?.email === "string" ? me.email : undefined;
  if (!await isStaff(ctx, person, email)) {
    throw failure("forbidden", "Staff only", { public: true });
  }
  return person;
}
