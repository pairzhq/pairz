/** `session.end`: the session a person shows ends. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { hash } from "../lib/secret.ts";

export default defineAction({
  description: "Ends the session whose secret is shown",
  // Unrecorded: its input is the secret.
  record: false,
  allow: inPerson,
  run: async (ctx, input: { secret: string }) => {
    const ended = await ctx.as().db.collection("credential").deleteOne({
      _id: await hash(input.secret),
      person: ctx.actor!.id,
      kind: "session",
    });
    return { ended: ended.acknowledged ? ended.deletedCount : 0 };
  },
});
