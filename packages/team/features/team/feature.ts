/**
 * Team: agents people make, beside those the app declares in code. A
 * person makes one (`agent.create`: a name to call it by, what it does,
 * instructions they can have written for them with `agent.draft`, a model,
 * tools, an emoji), changes it (`agent.update`) or removes it
 * (`agent.delete`). Chat meets them through its `agentSources` resource
 * (`agent.define`): they work like any agent, where they work.
 *
 * With the access feature, an agent says where it works (`in`: one space,
 * several, or all of them, guests' chats too), and who sees it there: only
 * those who manage every space on its list change it, and its list
 * (`seen.set`). The app's default agents work everywhere until the org or a
 * space says otherwise; its owners and admins change them (the org's version
 * of each), take them out of every space (`agent.delete`), or have them as
 * the app does again (`agent.reset`). Without it, every agent is everyone's.
 *
 * Agents do the same for their person, with the tools an app gives those it
 * lets: who there is (`list_agents`), a new one (`propose_agent`), changing
 * one and where it works (`change_agent`); what changes something is the
 * person's to allow.
 *
 * ```ts
 * features: [models, chat, ...access, team, app]
 * ```
 */
import { failure, type Feature, type Reshape } from "pairz";
import { ALL, GUESTS } from "pairz/features/spaces/contract";

/**
 * Where an agent belonged, up to rc.134 (a space, or the org, as one that said nothing), as a list
 * (spaces' lib/seen.ts). Where it works, spaces' `member.upgradeAgents` says then.
 */
const seen: Reshape = {
  collection: "agent",
  doc: (doc) =>
    Array.isArray(doc.in)
      ? undefined
      : { ...doc, in: doc.in === undefined || doc.in === ALL ? [ALL, GUESTS] : [doc.in] },
  // One that works in no space is where it was made, or else in one there isn't: who runs the org
  // finds it.
  back: ({ home = "none", ...doc }) => {
    if (!Array.isArray(doc.in)) return undefined;
    return { ...doc, in: doc.in.includes(ALL) ? ALL : doc.in[0] ?? home };
  },
};

export default {
  requires: ["chat"],
  reshapes: { "agent.seen": seen },
  // An agent is a member of spaces, with its tools and model: its Actions check what it's given.
  guard: (_actor, { collection, access, direct }) => {
    if (collection === "agent" && direct && access === "write") {
      throw failure("forbidden", "Agents change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
