import { defineAction, failure, forbidden, invalid, people } from "../../../runtime/mod.ts";
import { appsAgent, mustFit } from "../lib/agents.ts";
import { within } from "../lib/audience.ts";
import { mustCover } from "../lib/can.ts";
import { PERSONAL } from "../lib/personal.ts";
import { reachOf } from "../lib/reach.ts";
import type { Shared } from "../lib/rules.ts";
import { ALL, type Seen, spacesOn, tidy } from "../lib/seen.ts";
import { mayAll, onlyTheirs } from "../lib/showing.ts";

/**
 * Who sees something: its whole list, as it's to be. Who may in every space on it does, before
 * and after; a space's managers may also take their own space off what others see too, and bring
 * in, and take out, an agent the app declares or all spaces have. An agent
 * asks its person before it shows something to more people.
 */
export default defineAction({
  description: "Say which spaces see something: a list of spaces, or all of them",
  input: {
    type: "object",
    properties: {
      on: { type: "string", description: "What it is: its collection (`document`)" },
      id: { type: "string" },
      in: {
        type: "array",
        items: { type: "string" },
        description:
          "The spaces that see it, or `*`, all of them and new ones; with `*`, `*guests` opens it " +
          "to guests too, and `-<space>` leaves one out",
      },
    },
    required: ["on", "id", "in"],
  },
  allow: people,
  atomic: true,
  async run(ctx, input: { on: string; id: string; in: string[] }): Promise<{ in: Seen }> {
    const shared = (ctx.resources.shared ?? {}) as Shared;
    const entry = Object.hasOwn(shared, input.on) ? shared[input.on] : undefined;
    if (!entry?.list) throw invalid(`"${input.on}" has no list of who sees it.`);
    type Thing = { _id: string; in: Seen; title?: string; name?: string; [own: string]: unknown };
    const system = ctx.as();
    // One of the app's agents is there, and everyone's to know, before it has a document.
    const app: Thing | undefined = entry.works ? await appsAgent(system, input.id) : undefined;
    const thing = app ?? await ctx.db.collection<Thing>(input.on).findOne({ _id: input.id });
    if (!thing) {
      throw failure("not_found", "That isn't there, or you can't see it.", { public: true });
    }
    const list = tidy(input.in) ?? (app && !input.in.length ? [] : undefined);
    if (!list) throw invalid("Say who sees it: at least one space, or all of them.");
    const named = spacesOn(list);
    const spaces = await system.db.collection("space").find({ _id: { $in: named } });
    if (spaces.length !== named.length) throw invalid("One of those spaces isn't there.");
    // An agent works for someone in their Personal space; anything else there is theirs alone.
    if (entry.works) await mustFit(ctx, input.id, list);
    else if (list.length > 1 && spaces.some((space) => space.kind === PERSONAL)) {
      throw invalid("A Personal space is one person's: what others see too isn't kept there.");
    }
    // Whose it is, when others only watch it: who watches isn't said here.
    const before = entry.own ? thing[entry.own] as Seen : thing.in;
    if (before.join() === list.join()) return { in: before };
    const reach = ctx.actor && ctx.actor.kind !== "system"
      ? await reachOf(ctx.actor, system)
      : undefined;
    const verb = entry.write ?? "write";
    const joins = !!entry.works && (!!app || before.includes(ALL));
    if (
      reach && !onlyTheirs(reach, before, list, joins) &&
      !(mayAll(reach, before, verb) && mayAll(reach, list, verb))
    ) {
      throw forbidden(
        list.includes("*") || before.includes("*")
          ? "Only the org's owners and admins say what all spaces see."
          : "You can only show it to spaces where you may do this, and it's in one where you can't.",
      );
    }
    if (!within(list, before)) await mustCover(ctx, list, thing.title ?? thing.name ?? "");
    // What goes with it when who sees it changes (a chat's messages): its feature's own Action.
    if (entry.seen) await system.call(entry.seen, { id: input.id, in: list });
    else {
      await system.db.collection(input.on).updateOne(
        { _id: input.id },
        { $set: { in: list }, ...(app ? { $setOnInsert: { at: new Date().toISOString() } } : {}) },
        { upsert: !!app },
      );
    }
    return { in: list };
  },
});
