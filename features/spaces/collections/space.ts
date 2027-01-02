/**
 * Spaces: what documents live in, what people are members of, and where
 * agents work. A shared space, an org or someone's Personal space is a space; so is a
 * single document shared on its own (its members are on it directly).
 */
import { type Actor, defineCollection, people } from "../../../runtime/mod.ts";
import type { Working } from "../actions/space.agents.ts";
import { outsideOf } from "../lib/outside.ts";
import { inASpace, ORG, reachOf, type Verb, where } from "../lib/reach.ts";
import type { Shared } from "../lib/rules.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface SpaceFields {
  name: string;
  // `shared`, `org`, `personal`… Only features give it meaning.
  kind: string;
  // The person whose Personal space it is.
  owner?: string;
  // When it was archived (`space.archive`): listed apart, until it's brought back.
  archived?: string;
  // Its default responder (`space.agent`): an agent working here, or null, no agent. Unsaid (nobody
  // chose), the org's.
  agent?: string | null;
  // The app's own (its `spaces` resource): its name and agents are as the app declares.
  declared?: boolean;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<SpaceFields>({
  queries: {
    /**
     * The spaces the actor reaches, by name, each with what they may do there
     * (`can`: `read`, `write`, `manage`), so a front end offers only that;
     * archived ones too, marked (`archived`), for a front end to list apart.
     * Not those they read only because the public does: those aren't theirs.
     */
    reached: {
      description: "The spaces the asker reaches, by name, each with what they may do there",
      allow: people,
      run: async (spaces, _, ctx) => {
        const found = await spaces.find({}, { sort: { name: 1 } });
        if (!ctx.actor) return found;
        const reach = await reachOf(ctx.actor, ctx);
        return found.filter((s) => reach.has(s._id) && !reach.get(s._id)!.open).map((s) => ({
          ...s,
          can: [...reach.get(s._id)!.can],
        }));
      },
    },
    /**
     * What the asker may say of who sees things, beside where they may write and manage
     * (`reached`): whether what all spaces see is theirs to say (`all`: who runs the org), and
     * the collections where it takes managing a space, not only writing in it (`managed`), and
     * whether there's more than one space to say it of (`several`: the org's; to a guest, theirs).
     */
    seeing: {
      description: "What the asker may say of who sees the org's things",
      allow: people,
      run: async (_spaces, _, ctx): Promise<Seeing> => {
        const shared = (ctx.resources.shared ?? {}) as Shared;
        const reach = ctx.actor ? await reachOf(ctx.actor, ctx) : undefined;
        return {
          all: !!reach?.get(ORG)?.can.has("manage"),
          managed: Object.keys(shared).filter((on) =>
            shared[on].list && shared[on].write === "manage"
          ).sort(),
          several: reach?.get(ORG)?.can.has("read")
            ? await ctx.call<boolean>("space.several", {})
            : [...reach?.keys() ?? []].filter((key) => inASpace(key, reach!)).length > 1,
        };
      },
    },
    /**
     * Where an agent can hand work, for the person it works for: the spaces they
     * may write in (not someone else's Personal one), each with who answers there. None for
     * work an agent from outside is behind: it stays where it is.
     */
    handoffs: {
      description: "Where an agent can hand work for its person: the spaces they may write in",
      // An agent's (a person asking has none): `allow` lets in an agent and its person alike.
      allow: people,
      run: async (spaces, _, ctx) => {
        const person = ctx.actor?.for as Actor | undefined;
        if (!person || outsideOf(ctx.actor)) return [];
        const found = await spaces.find({
          _id: { $in: where(await reachOf(person, ctx), "write") },
        }, {
          sort: { name: 1 },
        });
        const mine = found.filter((s) => s.kind !== "personal" || s.owner === person.id);
        const agents = await ctx.call<Working[]>("space.agents", {
          spaces: mine.map((s) => s._id),
        });
        return mine.map((s) => ({
          _id: s._id,
          name: s.name,
          kind: s.kind,
          agents: agents.filter(({ spaces }) => spaces.includes(s._id)).map(({ id }) => id),
        }));
      },
    },
  },
});

export type Space = SpaceFields & { _id: string };

/** A space as `space.reached` answers: with what the asker may do there. */
export type Reached = Space & { can: Verb[] };

/** What the asker may say of who sees things, as `space.seeing` answers. */
export type Seeing = { all: boolean; managed: string[]; several: boolean };
