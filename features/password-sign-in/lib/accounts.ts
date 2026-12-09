/**
 * Accounts by identifier, which trusted code makes: password sign-in has no
 * sign-up. An admin's screen calls its Actions (`password.set`,
 * `password.import`, `password.remove`) through an Action of the app's own
 * that says who may (`allow`, and the app's rule), and an import calls them
 * as the system. An identifier that's someone else's is refused
 * (`invalid`).
 */
import { type Context, failure } from "../../../runtime/mod.ts";
import type { PasswordLogin } from "../collections/password_login.ts";
import { identifierIn } from "./identifiers.ts";
import { keepPerson } from "./people.ts";
import { passwordOf } from "./settings.ts";

/**
 * The person's account under `identifier`, with `hash` when given (else the
 * one they had), and them as identity knows them. Whether they're new, and
 * whether a password they had was replaced.
 */
export async function keep(
  ctx: Context,
  given: { person: string; identifier: string; name?: string; at?: string },
  hash?: string,
): Promise<{ new: boolean; replaced: boolean }> {
  const identifier = identifierIn(given.identifier, passwordOf(ctx).ignore);
  const logins = ctx.as().db.collection<PasswordLogin>("password_login");
  const taken = await logins.findOne({ _id: identifier });
  if (taken && taken.person !== given.person) {
    throw failure("invalid", `"${identifier}" is someone else's.`, { public: true });
  }
  const had = taken ?? await logins.findOne({ person: given.person });
  if (had && had._id !== identifier) await logins.deleteOne({ _id: had._id });
  const now = new Date().toISOString();
  const kept = hash ?? had?.hash;
  await logins.replaceOne({ _id: identifier }, {
    _id: identifier,
    person: given.person,
    ...(kept
      ? { hash: kept, changed: hash && hash !== had?.hash ? now : had?.changed ?? now }
      : {}),
    at: had?.at ?? given.at ?? now,
  }, { upsert: true });
  await keepPerson(ctx, given.person, { name: given.name, at: given.at });
  return { new: !had, replaced: !!hash && !!had?.hash && hash !== had.hash };
}
