/**
 * Plugins' front end, for the browser (`@pairz/plugins/web`): `pluginsWeb`, a
 * space's Toolbox → Plugins (the list, a plugin's screen, installing one).
 * Add it beside the web shell's and spaces':
 *
 * ```ts
 * import { pluginsWeb } from "@pairz/plugins/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, pluginsWeb], root });
 * ```
 *
 * In Portuguese, `pluginsPtBr` after it says its words (features/plugins-pt-br).
 */
export { pluginsWeb } from "./features/plugins/web.ts";
export { pluginsPtBr } from "./features/plugins-pt-br/mod.ts";
