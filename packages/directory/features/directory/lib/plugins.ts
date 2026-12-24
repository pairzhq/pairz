/**
 * Plugins, as the directory knows them: by name, exact version and content,
 * all just text to it. What one holds and what installing it does are the
 * app's (its orgs' runtimes').
 */

// One exact version of a plugin: its name, its version, and the hash of all it holds, as the app's
// plugins compute it, so nothing changed since goes by the same one. Its comments are `//`: a doc
// comment would be a description its schema never had.
export interface ExactPlugin {
  /** @pattern ^[a-z0-9][a-z0-9-]{0,63}$ */
  plugin: string;
  /** @pattern ^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$ */
  version: string;
  /** @pattern ^[0-9A-Za-z][0-9A-Za-z:_+/=-]{31,199}$ */
  hash: string;
}
