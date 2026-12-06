import type { Plugin } from "pairz";

/** The web plugin's own fields: it draws in Pairz's web shell. */
export default { requires: ["web-shell"] } satisfies Partial<Plugin>;
