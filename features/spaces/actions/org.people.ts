/**
 * `org.people`: who's in the org, with their roles, names and emails, for its
 * members (not its guests): owners first.
 */
import { defineAction, forbidden, people } from "../../../runtime/mod.ts";
import { ORG } from "../lib/reach.ts";
import { standing } from "../lib/org.ts";

export default defineAction({
  description: "Who's in the org, with their roles, names and emails: for its members",
  allow: people,
  run: async (ctx, _: Record<string, never>) => {
    const mine = await standing(ctx);
    if (!mine || mine === "guest") throw forbidden("Only the org's members see who's in it.");
    const held = await ctx.as().db.collection<{ member: string; role: string }>("member").find({
      space: ORG,
    });
    const ids = held.map((m) => m.member.slice("person:".length));
    const people = ids.length
      ? await ctx.as().db.collection<
        { _id: string; name?: string; email?: string; picture?: string }
      >(
        "person",
      ).find({ _id: { $in: ids } })
      : [];
    const known = new Map(people.map((p) => [p._id, p]));
    const order = { owner: 0, admin: 1, member: 2, guest: 3 } as Record<string, number>;
    return {
      people: held.map((m) => {
        const id = m.member.slice("person:".length);
        const p = known.get(id);
        return {
          person: id,
          role: m.role,
          ...(p?.name ? { name: p.name } : {}),
          ...(p?.email ? { email: p.email } : {}),
          ...(p?.picture ? { picture: p.picture } : {}),
        };
      }).sort((a, b) =>
        (order[a.role] ?? 9) - (order[b.role] ?? 9) ||
        (a.name ?? a.person).localeCompare(b.name ?? b.person)
      ),
    };
  },
});
