/**
 * What a sign-in keeps of a person, as identity knows people (its `person`:
 * their email, a name if they had none), and the session it ends with.
 * Email sign-in takes these from the contract too.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { Person } from "../../identity/contract.ts";

/**
 * Keeps what a sign-in proved about a person: their email (identity's
 * `person.email`, what invitations find people by; none for someone who
 * signs in by an identifier), the name they gave when they have none (and
 * never chose one: `person.rename`), and when they came (`at`, kept from
 * before; an import's).
 */
export async function keepPerson(
  ctx: Context,
  person: string,
  given: { email?: string; name?: string; at?: string },
): Promise<void> {
  const people = ctx.as().db.collection<Person>("person");
  const known = await people.findOne({ _id: person });
  const name = given.name?.trim();
  await people.updateOne({ _id: person }, {
    $set: {
      ...(given.email ? { email: given.email } : {}),
      ...(name && !known?.name && !known?.named ? { name } : {}),
      at: known?.at ?? given.at ?? new Date().toISOString(),
    },
  }, { upsert: true });
}

/** A new session for a person: what a sign-in that ends signed in answers. */
export async function sessionFor(ctx: Context, person: string): Promise<string> {
  const { session } = await ctx.call<{ session: string }>("session.start", { person });
  return session;
}
