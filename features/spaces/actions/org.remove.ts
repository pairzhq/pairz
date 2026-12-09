/**
 * `org.remove`: someone taken out of the org, by its owners and admins. Their
 * memberships end, and the shared spaces only they managed go to someone who
 * stays (`to`: the caller, by default); their Personal space stays, where the
 * org's admins still reach it. Their sessions and keys end at once.
 */
import { defineAction, forbidden, inPerson, invalid } from "../../../runtime/mod.ts";
import { ORG, orgRoleOf, rolesOf } from "../lib/reach.ts";
import { type DirectoryPort, keepsAnOwner, runs } from "../lib/org.ts";

export default defineAction({
  description:
    "Takes someone out of the org: their memberships end, and the shared spaces only they " +
    "managed go to `to` (you, by default)",
  allow: inPerson,
  run: async (ctx, input: { person: string; to?: string }) => {
    const mine = await runs(ctx);
    const theirs = await orgRoleOf({ kind: "person", id: input.person }, ctx.as());
    if (!theirs) throw invalid("They aren't in this org.");
    if (theirs === "owner" && mine !== "owner" && mine !== "staff") {
      throw forbidden("Only owners take an owner out.");
    }
    await keepsAnOwner(ctx, input.person);
    const heir = input.to ?? ctx.actor!.id;
    if (heir === input.person) throw invalid("Hand their spaces to someone who stays.");
    const key = `person:${input.person}`;
    const members = ctx.as().db.collection<{ member: string; space: string; role: string }>(
      "member",
    );
    const manages = (r: string) => (rolesOf(ctx)[r] ?? []).includes("manage");
    const handed: string[] = [];
    await ctx.as().transaction(async (tx) => {
      const theirs = tx.db.collection<{ member: string; space: string; role: string }>("member");
      for (const m of await members.find({ member: key, space: { $ne: ORG } })) {
        const space = await tx.db.collection("space").findOne({ _id: m.space });
        if (space?.kind !== "personal" && manages(m.role)) {
          const others = (await theirs.find({ space: m.space })).filter((o) =>
            o.member !== key && !o.member.startsWith("agent:") && manages(o.role)
          );
          if (!others.length) {
            await theirs.replaceOne(
              { _id: `${m.space}|person:${heir}` },
              { member: `person:${heir}`, space: m.space, role: "manager" },
              { upsert: true },
            );
            handed.push(m.space);
          }
        }
        await theirs.deleteOne({ _id: `${m.space}|${key}` });
      }
      await theirs.deleteOne({ _id: `${ORG}|${key}` });
    });
    // Their sessions and keys end: they're out at once, wherever they're signed in.
    await ctx.as().call("credential.revoke", { person: input.person });
    // And they no longer belong, where the directory routes them.
    await (ctx.resources.directory as DirectoryPort | undefined)?.leave?.(input.person);
    return { handed };
  },
});
