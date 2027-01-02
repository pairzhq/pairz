/**
 * `space.create`: a new space (shared by default), managed by whoever makes
 * it. The org's agents work there at once, as in every space. Not one the app declares
 * (see lib/declared.ts): those are the app's, made by `space.keep`.
 */
import { defineAction, inPerson, invalid } from "../../../runtime/mod.ts";
import { declaredOf } from "../lib/declared.ts";
import { memberKey, orgRoleOf } from "../lib/reach.ts";
import { isPersonal, spaceAt } from "../lib/seen.ts";

export default defineAction({
  description: "Makes a space (a shared one, an org…); its maker manages it",
  allow: inPerson,
  run: async (ctx, input: { id?: string; name: string; kind?: string }) => {
    // A guest's, through a key of theirs too: the person's role says.
    const person = { kind: ctx.actor!.kind, id: ctx.actor!.id };
    if (await orgRoleOf(person, ctx.as()) === "guest") {
      throw Object.assign(new Error("Guests work in the spaces they're invited to."), {
        code: "forbidden",
      });
    }
    // A space the app declares is the app's (`space.keep` makes it): made first by a person,
    // they would manage it, and the app's customers with it.
    if (input.id !== undefined && declaredOf(ctx, input.id)) {
      throw Object.assign(new Error(`Space "${input.id}" is the app's own.`), {
        code: "forbidden",
      });
    }
    // What a list or a place means something else by (`*`, `-hr`, `thread:t1`), or Ana's Personal space.
    if (input.id !== undefined && (!spaceAt(input.id) || isPersonal(input.id))) {
      throw invalid(
        `"${input.id}" can't be a space's id: it has no ":", and doesn't start with "-".`,
      );
    }
    const id = input.id ?? crypto.randomUUID();
    // Its maker manages it: a person, even through a key of theirs (which stays in its own space).
    const who = memberKey(person);
    // Nobody reaches a space before it exists: it's made as the system, for them.
    await ctx.as().transaction(async (tx) => {
      await tx.db.collection("member").insertOne({
        _id: `${id}|${who}`,
        member: who,
        space: id,
        role: "manager",
      });
      await tx.db.collection("space").insertOne({
        _id: id,
        name: input.name,
        kind: input.kind ?? "shared",
      });
    });
    return { space: id };
  },
});
