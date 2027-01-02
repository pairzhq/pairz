/**
 * `session.start`: a session for a person a sign-in method has verified (the
 * system calls it: a sign-in feature's Action, never a person).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { hash, LASTS, secret } from "../lib/secret.ts";

export default defineAction({
  description: "Starts a session for a verified person; its secret is returned once",
  // Unrecorded: its result is the secret, which must never land in the log.
  record: false,
  // `staff`: platform staff entering an org, who reach all of it (on the record as them).
  run: async (ctx, input: { person: string; ms?: number; staff?: boolean }) => {
    const made = secret("ses");
    const now = Date.now();
    await ctx.db.collection("credential").insertOne({
      _id: await hash(made),
      kind: "session",
      person: input.person,
      hint: made.slice(0, 8),
      ...(input.staff ? { staff: true } : {}),
      expires: new Date(now + (input.ms ?? LASTS)).toISOString(),
      at: new Date(now).toISOString(),
    });
    return { session: made };
  },
});
