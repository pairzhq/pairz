/**
 * Reading plugins from this machine's folders (`@pairz/plugins/folder`), for
 * the server that offers them: `readPlugin`. Apart from the feature, so an
 * app whose plugins are kept elsewhere never loads the file system: it gives
 * `pluginOf` their files.
 */
export { readPlugin } from "./features/plugins/lib/folder.ts";
