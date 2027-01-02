/**
 * Who's in the org and where, for its Members screen (`member.who`): each person and agent once,
 * with the spaces they're in, as far as the asker reads them. People's Personal spaces say
 * nothing of who works where, so they're left out unless asked for.
 */
import type { ReadContext } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { PERSONAL } from "./personal.ts";
import { live, ORG, type OrgRole, orgRoleOf, reachOf, rolesOf } from "./reach.ts";

/** Somewhere someone is, and their role there; `last`: its only manager, who can't leave it so. */
export type Seat = { space: string; role: string; last?: true };

/** A person (`person:ana`), an agent (`agent:maya`) or a space that draws on others (`space:lab`). */
export type Someone = { key: string; role?: OrgRole; last?: true; in: Seat[] };

/** Everyone asked about, and what of them is the asker's to change: who runs the org, and owns it. */
export type Everyone = { people: Someone[]; runs: boolean; owns: boolean };

/** The memberships the asker reads, of spaces: where people and agents work. */
const seats = async (ctx: ReadContext, filter: Record<string, unknown> = {}): Promise<Member[]> =>
  (await ctx.db.collection<Member>("member").find({ ...filter, on: { $exists: false } }))
    .filter((m) => live(m) && /^(person|agent|space):/.test(m.member));

/** Everyone in the org; or in `space`, with where else they are. */
export async function everyone(ctx: ReadContext, space?: string): Promise<Everyone> {
  const here = space === undefined ? undefined : await seats(ctx, { space });
  const found = here
    ? await seats(ctx, { member: { $in: here.map((m) => m.member) } })
    : await seats(ctx);
  const personal = new Set(
    (await ctx.db.collection("space").find({ kind: PERSONAL })).map((s) => String(s._id)),
  );
  const shown = found.filter((m) => m.space === space || !personal.has(m.space));
  const roles = rolesOf(ctx);
  const managed = (role: string) => (roles[role] ?? []).includes("manage");
  const managers = new Map<string, number>();
  const spaces = [...new Set(shown.map((m) => m.space))];
  for (const m of await seats(ctx, { space: { $in: spaces } })) {
    const keeps = m.space === ORG
      ? m.role === "owner"
      : managed(m.role) && !m.member.startsWith("agent:") && m.until === undefined;
    if (keeps) managers.set(m.space, (managers.get(m.space) ?? 0) + 1);
  }
  const last = (m: Member) =>
    managers.get(m.space) === 1 && (m.space === ORG ? m.role === "owner" : managed(m.role));
  const people = new Map<string, Someone>();
  for (const m of shown) {
    const one = people.get(m.member) ?? { key: m.member, in: [] };
    people.set(m.member, one);
    if (m.space === ORG) {
      one.role = m.role as OrgRole;
      if (last(m)) one.last = true;
    } else one.in.push({ space: m.space, role: m.role, ...(last(m) ? { last: true } : {}) });
  }
  const actor = ctx.actor;
  return {
    people: [...people.values()].filter((one) => space !== undefined || !isSpace(one.key)),
    runs: !!actor && !!(await reachOf(actor, ctx)).get(ORG)?.can.has("manage"),
    owns: !!actor && (actor.staff === true || await orgRoleOf(actor, ctx) === "owner"),
  };
}

const isSpace = (key: string) => key.startsWith("space:");
