# @pairz/team

Agents people make, and the models an org's agents think with, for
[Pairz](https://github.com/pairzhq/pairz): two features beside its `chat`, whose agents are the
app's own, in its code.

```sh
npm install @pairz/team pairz          # Node 24+, Bun
deno add jsr:@pairz/team jsr:@pairz/pairz
```

It goes with Pairz at the same version (they're released together): `@pairz/team@x.y.z` with
`pairz@x.y.z`.

```ts
import { team, tiers } from "@pairz/team";

const runtime = await createRuntime({
  store,
  features: [models, chat, ...access, team, tiers, app],
});
```

```ts
// In the browser, beside the web shell's and spaces' front ends:
import { teamWeb, tiersWeb } from "@pairz/team/web";
```

| Import                 | What it has                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `@pairz/team`          | `team`, `tiers`                                                                      |
| `@pairz/team/web`      | `teamWeb` (an agent's page, making one, adding one to a space), `tiersWeb`           |
| `@pairz/team/contract` | their shapes (`AgentDoc`, `ModelPick`, `Tier`, `Shown`…), for features built on them |

- **`team`**: agents people make, with their instructions, tools and model, each with a list of the
  spaces it works in (`in`), changed by who manages all of them; deleted, one leaves every space.
  Its collection is `agent`; chat asks it what an agent not in the app's code is (the `agentSources`
  resource). The app's agents need no document: one of their name says where it works, when that
  isn't as the app has it, and only what the org changed of it (of its tools, `{ add, remove }`), so
  what the app changes later reaches it. Agents do as much for their person, who allows each change:
  `list_agents`, `propose_agent`, `change_agent` (an app gives them to the agents it lets). An agent
  keeps which integrations it may use (`integrations`: all when absent, none when empty), and
  whether it came from outside (`outside`, set by `agent.create` and never taken off:
  [an agent from outside](https://github.com/pairzhq/pairz/blob/main/docs/guides/agents.md#an-agent-from-outside)).
  Another feature adds its part to an agent's page with the `agentPanels` resource (`AgentPanel`),
  as `mcpClient` does for its integrations.
- **`tiers`**: which model each of the app's agents thinks with, by tier ("Everyday", "Expert"): the
  first that applies of a space's pick, the space's tier, the org's pick, the org's tier and its
  plan's (the `planTier` resource, which `@pairz/billing`'s credits fill). Its collection is
  `modelChoice`; chat asks it through the `agentModel` resource. An org puts its tiers in its own
  order (`tiers.order`), and says what members can use: all tiers, up to one, or only the default
  (`tiers.cap`). Where the app has people's plans (Claude Code, ChatGPT…), each turn's chain runs in
  the tier's order, each model on its person's plans that run it, then on credits; an org that turns
  on members' subscriptions whenever possible (`tiers.plansFirst`) has every model run on their
  plans before any on credits, then the tier's `fallbacks` on their plans only.

Its front end's words are `team.<key>`: see
[WORDS.md](https://github.com/pairzhq/pairz/blob/main/packages/team/WORDS.md).

Through 1.0.0-rc.32 these were `team` and `tiers` in `pairz/plugins/agents`, and `teamWeb` and
`tiersWeb` in `pairz/plugins/agents/web`. Their names (collections, Actions, events, Views,
resources) are the same, so an app's data stays as it is: only its imports change. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md).
