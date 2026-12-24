/**
 * Plugins: skills, agents, integrations, boards and routines that go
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
 *   made; an install that stops goes on when it's run again.
 * - **`plugin.list`, `plugin.get`** say what a space may have: what each
 *   adds, reaches and charges, and where it stands there.
 * - **The record** (`pluginInstall`) keeps the version and each part's id, in
 *   its space.
 *
 * What a plugin may bring follows what the app has: agents with
 * `@pairz/team`, boards with `@pairz/work`, skills, routines and
 * integrations with Pairz's. One that needs what isn't there says so, and
 * isn't installed.
 *
 * Its front end is `pluginsWeb` (`@pairz/plugins/web`).
 *
 * ```ts
 * features: [models, chat, ...access, skills, routines, team, boards, plugins, app]
 * ```
 */
import { failure, type Feature } from "pairz";
import type { Plugins } from "./contract.ts";

export default {
  requires: ["chat", "spaces"],
  // A record says what an install made: only the install writes it.
  guard: (_actor, { collection, access, direct }) => {
    if (collection === "pluginInstall" && direct && access === "write") {
      throw failure("forbidden", "Plugins are installed with plugin.install.", { public: true });
    }
    return undefined;
  },
  // Offered by the name it's known by everywhere, so it's found by it.
  check({ resources }) {
    for (const [name, plugin] of Object.entries((resources.plugins ?? {}) as Plugins)) {
      const own = plugin?.manifest?.name;
      if (plugin && own !== name) {
        throw new Error(`resources.plugins.${name} is the plugin "${own}": offer it by that name`);
      }
    }
  },
} satisfies Partial<Feature>;
