/**
 * `seen.count`: how many people would see something with this list, and how many of them are
 * guests: what someone is told before they say who sees it. A space they don't reach isn't
 * counted, nor the org's people for who isn't among them.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { readersOf } from "../lib/audience.ts";
import { reachOf } from "../lib/reach.ts";
import { ALL, GUESTS, OUT } from "../lib/seen.ts";

export default defineAction({
  description: "How many people would see something seen by these spaces, and how many are guests",
  // A question, asked as someone picks: it records nothing.
  record: false,
  allow: people,
  async run(ctx, input: { in: string[] }): Promise<{ people: number; guests: number }> {
    const { actor } = ctx;
    const system = ctx.as();
    const reach = actor && actor.kind !== "system" ? await reachOf(actor, system) : undefined;
    const known = (one: string) =>
      !reach || reach.has(one.startsWith(OUT) || one === GUESTS ? ALL : one);
    const found = await readersOf(input.in.filter(known), system);
    return { people: found.people.size, guests: found.guests.size };
  },
});
