/**
 * Team: agents people make, beside those the app declares in code. A
 * person makes one (`agent.create`: a name to call it by, what it does,
 * instructions they can have written for them with `agent.draft`, a model,
 * tools, an emoji), changes it (`agent.update`) or removes it
 * (`agent.delete`). Chat meets them through its `agentSources` resource
 * (`agent.define`): they work like any agent, where they work.
 *
 * With the access feature, an agent belongs to the space it was made in
 * (`in`): only that space's managers change it, and it's read wherever
 * it's a member; adding it to a space is the spaces feature's (`member.set`,
 * by a manager who has met it). Without it, every agent is everyone's.
 *
 * The org's team (with the access feature): the app's default agents, then
 * those the org made for itself (`in: "*"`), which work in every space. Its
 * owners and admins change the app's ones (the org's version of each), take
 * them off the team (`agent.delete`) and back (`agent.restore`), or back to
 * the app's (`agent.reset`). An agent proposes one (`propose_agent`, the
 * tool an app gives agents it lets): its person sees it and says yes or no.
 *
 * ```ts
 * features: [models, chat, ...access, team, app]
 * ```
 */
import { failure, type Feature } from "pairz";

export default {
  requires: ["chat"],
  // An agent is a member of spaces, with its tools and model: its Actions check what it's given.
  guard: (_actor, { collection, access, direct }) => {
    if (collection === "agent" && direct && access === "write") {
      throw failure("forbidden", "Agents change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
