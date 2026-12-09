/**
 * Changing who is a member of a space (`member.set`, `member.remove`): who
 * may, where the members are kept, and the timer that ends a membership at
 * its `until`.
 */
import { type Context, forbidden, invalid } from "../../../runtime/mod.ts";
import { may, must } from "./can.ts";
import { declaredAgent } from "./declared.ts";
import { docKey } from "./reach.ts";

// A member: a person, an agent or a key (`{ kind, id }`), or another space (`{ kind: "space", id }`).
// Open, as its schema always was.
export type Who = { kind: string; id: string; [field: string]: unknown };

/** The timer that ends a membership (`<space>|<member>`) at its `until`. */
const timerOf = (id: string) => `member.expire:${id}`;

/** An end said as ISO 8601, as it's kept; refused unless it's a time still to come. */
export function endOf(until: string): string {
  const at = Date.parse(until);
  if (!Number.isFinite(at)) throw invalid(`"${until}" isn't a time: say one as ISO 8601.`);
  if (at <= Date.now()) throw invalid("A membership's end (until) is a time still to come.");
  return new Date(at).toISOString();
}

/**
 * Has time end the membership `<space>|<member>` at `until`; without one, the
 * timer it had (`before`, when it had an end) goes.
 */
export async function endAt(
  ctx: Context,
  space: string,
  member: string,
  until: string | undefined,
  before: { until?: string } | null,
) {
  const id = timerOf(`${space}|${member}`);
  // The system's timer: its call is on the record as the system's, not the manager's.
  const system = ctx.as();
  if (until) await system.schedule("member.expire", { space, member, until }, { at: until, id });
  else if (before?.until) await system.unschedule(id);
}

/** The membership `<space>|<member>`, as it is before a change. */
export const membershipOf = (ctx: Context, space: string, member: string) =>
  ctx.as().db.collection<{ until?: string }>("member").findOne({ _id: `${space}|${member}` });

/**
 * Throws unless the caller manages `space` (or, for a document of a shared
 * collection, it or the space it's in). Answers where its members are kept.
 */
export async function manages(ctx: Context, space: string, on?: string): Promise<string> {
  if (!on) {
    await must(ctx, "manage", space, `You don't manage "${space}".`);
    return space;
  }
  const all = (ctx.resources.shared ?? {}) as Record<string, { field?: string }>;
  const shared = Object.hasOwn(all, on) ? all[on] : undefined;
  const doc = shared ? await ctx.as().db.collection(on).findOne({ _id: space }) : null;
  if (!doc || !shared) throw forbidden(`No ${on} "${space}".`);
  const key = docKey(on, space);
  const home = String(doc[shared.field ?? "in"]);
  if (!await may(ctx, "manage", space, on)) {
    await must(ctx, "manage", home, `You don't manage "${home}".`);
  }
  return key;
}

/** Throws unless `member` may leave or change role in `space`: the app's own agents there stay. */
export function appsOwn(ctx: Context, space: string, member: { kind: string; id: string }) {
  if (member.kind === "agent" && declaredAgent(ctx, space, member.id)) {
    throw forbidden(`${member.id} works here as the app declares: its settings keep it.`);
  }
}
