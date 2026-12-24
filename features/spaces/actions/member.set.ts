/**
 * `member.set` and `member.remove`: who is a member of a space, with what
 * role. Only those who manage a space change its members. A member is a
 * person or an agent (`{ kind, id }`), or another space (`{ kind: "space",
 * id }`), which then draws on this one. A document shared on its own is the
 * space, `on` its collection; managing its space manages its sharing. A
 * contact (someone outside the org) is a member of documents only: its chat.
 * People join a space by accepting an invitation (`invitation.send`) or a
 * request they made: here, a person who's in already only changes role. The
 * app's own trusted code (the system: provisioning, an import) seats people
 * directly, in its transaction too (atomic).
 * An agent joins at once, as a viewer or an editor, if the manager adding
 * it has met it (see lib/agents.ts); taken out, it no longer answers there. A
 * key (`{ kind: "key", id }`) is seated by the feature that made it, with
 * the role what it may do says; its managers take it out (which revokes it).
 *
 * A membership may end at a time (`until`, ISO 8601, still to come): past
 * it, reach ignores it, and a timer removes it then (`member.expire`, on the
 * record as the system's). Set again without `until`, it lasts. A space's
 * last manager is never given an end.
 */
import { defineAction, forbidden, inPerson, invalid } from "../../../runtime/mod.ts";
import { mustFit, mustKnow, unseat } from "../lib/agents.ts";
import { joinable } from "../lib/personal.ts";
import { checkRole, seat } from "../lib/seat.ts";
import { memberKey, ORG } from "../lib/reach.ts";
import { appsOwn, endAt, endOf, manages, membershipOf, type Who } from "../lib/members.ts";

export default defineAction({
  description: "Makes someone a member of a space, with a role, until a time if said",
  allow: inPerson,
  atomic: true,
  run: async (ctx, input: {
    space: string;
    member: Who;
    role: string;
    on?: string;
    // A space drawing on this one lets its contacts read it too.
    contacts?: "read";
    // When the membership ends (ISO 8601, still to come); none, it lasts.
    /** @maxLength 40 */
    until?: string;
  }) => {
    if (input.space === ORG) throw forbidden("Org roles change with org.role.");
    const until = input.until === undefined ? undefined : endOf(input.until);
    // A key's role follows from what it may do: only trusted code (its feature's) seats one.
    if (input.member.kind === "key" && ctx.actor && ctx.actor.kind !== "system") {
      throw invalid(
        "A key's role follows from what it may do: make another key for something else.",
      );
    }
    const place = await manages(ctx, input.space, input.on);
    const key = memberKey(input.member);
    checkRole(ctx, key, input.role);
    const before = await membershipOf(ctx, place, key);
    if (!input.on && input.role !== "editor") appsOwn(ctx, input.space, input.member);
    if (!input.on) {
      const space = await ctx.as().db.collection("space").findOne({ _id: input.space });
      joinable(space, key);
      if (input.member.kind === "agent") {
        await mustKnow(ctx, input.member.id);
        await mustFit(ctx, input.member.id, space);
      }
      // Trusted code seats people itself; a person managing a space invites them.
      if (input.member.kind === "person" && !before && ctx.actor && ctx.actor.kind !== "system") {
        throw Object.assign(
          new Error(
            "People join by invitation: invite them by email, and they join once they accept.",
          ),
          { code: "invalid" },
        );
      }
      await seat(ctx, place, key, input.role, input.contacts as "read" | undefined, until);
    } else {
      await ctx.as().db.collection("member").replaceOne(
        { _id: `${place}|${key}` },
        { member: key, space: place, role: input.role, on: input.on, ...(until ? { until } : {}) },
        { upsert: true },
      );
    }
    await endAt(ctx, place, key, until, before);
    // An agent made a viewer answers there no more.
    if (!input.on && input.member.kind === "agent") {
      await unseat(ctx.as(), input.member.id, [input.space]);
    }
  },
});
