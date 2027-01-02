/**
 * `session.renew`: a session in use lasts again as long as a new one, once a
 * day at most: a day's other calls read it and write nothing. The system's: a
 * route calls it with its request's cookie, then sets the cookie again when it
 * answers `renewed`. One that ended, expired or was revoked stays so, and one
 * its sign-in made shorter (`session.start`'s `ms`) ends when it said.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Credential } from "../collections/credential.ts";
import { hash, LASTS } from "../lib/secret.ts";

const DAY = 86_400_000;

export default defineAction({
  description: "Renews a session in use, once a day at most: it lasts again as long as a new one",
  // Unrecorded: its input is the secret.
  record: false,
  run: async (ctx, input: { secret: string }) => {
    const sessions = ctx.db.collection<Credential>("credential");
    const found = await sessions.findOne({ _id: await hash(input.secret), kind: "session" });
    const now = Date.now();
    const until = Date.parse(found?.expires ?? "");
    const due = now < until && until < now + LASTS - DAY;
    if (!found || !due || until - Date.parse(found.at) < LASTS) return { renewed: false };
    // Ended meanwhile, it isn't there to renew.
    const { matchedCount } = await sessions.updateOne({ _id: found._id }, {
      $set: { expires: new Date(now + LASTS).toISOString() },
    });
    return { renewed: matchedCount > 0 };
  },
});
