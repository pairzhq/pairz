/**
 * Plugins' words in Brazilian Portuguese (`plugins.*`: the package's
 * WORDS.md): a feature of the page's, after `pluginsWeb` and after Pairz's
 * `ptBR`, so an app's own feature after it still has the last word.
 *
 * ```ts
 * import { pluginsPtBr, pluginsWeb } from "@pairz/plugins/web";
 * await web({ root, features: [ptBR, webShell, spacesWeb, pluginsWeb, pluginsPtBr] });
 * ```
 */
import type { Feature } from "pairz";

export default {} satisfies Partial<Feature>;
