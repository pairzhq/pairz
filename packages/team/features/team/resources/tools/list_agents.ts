/**
 * `list_agents`: every agent the person it works for has met (`agent.known`,
 * as them, where the conversation is): what each is called, does, and where
 * it works.
 */
import { personOf } from "pairz";
import { type Agent, tool } from "pairz/features/chat/contract";
import { ALL, type Seen, sees, spacesOn } from "pairz/features/spaces/contract";

type Space = { _id: string; name: string };

/** Where one works, by the spaces they see; those they don't are counted. */
function where(list: Seen, spaces: Space[]): string {
  if (!list.length) return "works nowhere now";
  const all = list.includes(ALL);
  const said = all
    ? spaces.filter((s) => !sees(list, s._id))
    : spaces.filter((s) => list.includes(s._id));
  const names = said.map((s) => `${s.name} (${s._id})`).join(", ");
  if (all) return `works in every space${names ? ` but ${names}` : ""}`;
  const more = spacesOn(list).length - said.length;
  const unseen = more ? `${more} you can't see from here` : "";
  return `works in ${[names, unseen].filter(Boolean).join(", and ")}`;
}

export default tool({
  // One from outside is told of no other agent.
  outside: false,
  title: "List agents",
  description: "Every agent the person you work for has met: what each is called (@name), what " +
    "it does, and the spaces it works in, with their ids. Use it before you propose a new one, " +
    "change one, or say who does what.",
  run: async (_: Record<string, never>, ctx) => {
    const person = personOf(ctx.actor);
    if (!person) return "Agents are listed for a person, and you aren't working for one here.";
    const { db } = ctx.as({ kind: "person", id: person });
    const [known, spaces] = await Promise.all([
      db.collection("agent").query<Record<string, Agent>>("known", {}),
      db.collection("space").query<Space[]>("reached", {}),
    ]);
    const lines = Object.entries(known).map(([id, agent]) =>
      `- @${id}${agent.name ? ` (${agent.name})` : ""}: ${
        [agent.description, where(agent.in ?? [], spaces)].filter(Boolean).join(" ")
      }${agent.from ? "; one of the app's" : ""}`
    );
    return lines.length ? lines.join("\n") : "No agents.";
  },
});
