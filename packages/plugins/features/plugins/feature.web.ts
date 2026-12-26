/**
 * Plugins' web front end, for the browser: a space's Plugins (spaces'
 * `spaceTabs`), with its skills and integrations as sections, which their
 * own features put there (`under: "plugins"`). The list says what each plugin
 * brings and where it stands; one opens on its own screen in place (`?item=`,
 * the web shell's items), with what it adds, reaches and charges. Those who
 * manage the space install it there, after a dialog that shows its prices;
 * once it's installed the screen
 * says what to do first and whom to ask. Every plugin has the same screens.
 * The org's page has the same list (the web shell's `orgSettings`), for its
 * owners and admins: installed there, one is the whole org's, and a space
 * turns on what it has its own of. Two more ask at the right moment: a new space, once it's named, may start
 * with one (spaces' `spaceStarts`), and chat's `welcome` has a step on what
 * the org started with: who came with it, what to do first, and the others
 * there are. An app says that step in its own words by patching its title:
 * `welcome: { plugins: { title: "Meet your team" } }`.
 * Add it beside the web shell's and spaces':
 *
 * ```ts
 * import { pluginsWeb } from "@pairz/plugins/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, pluginsWeb], root });
 * ```
 *
 * In Portuguese, `pluginsPtBr` after it says its words.
 */
import type { Feature } from "pairz";

export default { requires: ["plugins", "web-shell"] } satisfies Partial<Feature>;
