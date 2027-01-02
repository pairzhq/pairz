/**
 * Plugins: skills, agents, integrations, workflows and routines that go
 * together, installed in a space in one step, and what using them costs. A
 * plugin is a folder of text (`plugin.json`, `skills/`, `agents/`), so
 * making one takes no code, and an app writes none for any one of them.
 *
 * - **The app offers them,** as plain data on the server, in its `plugins`
 *   resource, each by its name:
 *   `plugins: { reviews: await readPlugin(new URL("./plugins/reviews/", import.meta.url)) }`
 *   (`@pairz/plugins/folder`, or `pluginOf` for files kept elsewhere).
 * - **`plugin.install`** (those who manage the space) makes each part as that
 *   person would by hand, with the same Actions, so a plugin never does more
 *   than they could. Everything wrong with one is said before anything is
 *   made, and an install that fails leaves nothing.
 * - **`plugin.update`** brings one to the version the app offers now: what
 *   nobody changed is replaced, what someone did stays, with the plugin's own
 *   beside it to take; and one that reaches or charges more than what was
 *   agreed to waits for a yes to that version.
 * - **`plugin.remove`** takes away what it added, prices first. Workflows, cards,
 *   documents and chats stay, and an agent or a skill someone changed.
 * - **For the whole org** (`plugin.install` in `*`, by its owners and
 *   admins): its skills and integrations are kept once, and its agents, with
 *   the app's it uses, work in every space and join new ones. A space turns
 *   it on for what it has its own of: its workflows, routines and prices.
 * - **What a new org starts with:** as it first opens, by itself, the plugin
 *   of the partner whose link brought it (`@pairz/directory`), when the app
 *   offers it and it's approved for them (and the app's beside it, when the
 *   partner's is only for a space, so every other has someone to answer), else the app's
 *   (`pluginDefaults: { org: "reviews" }`), else none. Orgs from before get
 *   none by themselves. An app whose own agents become a plugin names
 *   `plugin.adopt` in its `upgrades`, and they have it as they are.
 * - **From outside,** where the app turns it on (`pluginImports: {}`):
 *   `plugin.import` brings a plugin written for Claude Code or Codex, or a
 *   skill, from a public repository on GitHub, or a server from the MCP
 *   registry, to one space. It waits for the org's owners and admins, who
 *   read it whole (`plugin.imported`) and say yes to that exact copy, naming
 *   the tools it may use (`plugin.approve`), or no (`plugin.refuse`). Then
 *   it's installed like any other: with no prices, workflows or routines, its
 *   agents held to less for good. A newer version, found each day or by
 *   `plugin.check`, waits the same way.
 * - **`plugin.list`, `plugin.get`** say what a space may have: what each
 *   adds, reaches and charges, and where it stands there.
 * - **The record** (`pluginInstall`) keeps the version and each part's id, in
 *   its space, and only these Actions write it.
 *
 * What a plugin may bring follows what the app has: agents with
 * `@pairz/team`, workflows with `@pairz/work`, skills, routines and
 * integrations with Pairz's. One that needs what isn't there says so, and
 * isn't installed.
 *
 * Its front end is `pluginsWeb` (`@pairz/plugins/web`).
 *
 * ```ts
 * features: [models, chat, ...access, skills, routines, team, workflows, plugins, app]
 * ```
 */
import { byCollection, type Feature, forbidden, type Guard } from "pairz";
import { reshapes } from "./lib/upgrade.ts";
import type { PluginDefaults, Plugins } from "./contract.ts";

/** Nobody reads or writes it from outside: Actions do, and say how to ask. */
const actionsOnly = (why: string): Guard => (_actor, { direct }) => {
  if (direct) throw forbidden(why);
  return undefined;
};

export default {
  requires: ["chat", "spaces"],
  guard: byCollection({
    // A record says what an install made: only the install writes it.
    pluginInstall: (_actor, { access, direct }) => {
      if (direct && access === "write") {
        throw forbidden("Plugins change with plugin.install, update and remove.");
      }
      return undefined;
    },
    // An import holds what somebody outside wrote, for those who decide on it.
    pluginImport: actionsOnly("Ask plugin.imports what was brought from outside."),
    pluginCopy: actionsOnly("Ask plugin.imports what was brought from outside."),
    // What the org started with is asked through its query.
    pluginStart: actionsOnly("Ask plugin.started what the org started with."),
  }),
  // Before a new org's timer: one with something on its record isn't new.
  upgrades: ["plugin.before", "plugin.upgradeWorkflows", "plugin.upgradeSeen"],
  reshapes,
  // Offered by the name it's known by everywhere, so it's found by it.
  check({ resources }) {
    for (const [name, plugin] of Object.entries((resources.plugins ?? {}) as Plugins)) {
      const own = plugin?.manifest?.name;
      if (plugin && own !== name) {
        throw new Error(`resources.plugins.${name} is the plugin "${own}": offer it by that name`);
      }
    }
    const { org } = (resources.pluginDefaults ?? {}) as PluginDefaults;
    if (org !== undefined && !(resources.plugins as Plugins | undefined)?.[org]) {
      throw new Error(`pluginDefaults.org is "${org}", which resources.plugins doesn't offer`);
    }
  },
} satisfies Partial<Feature>;
