import type { Feature } from "pairz";

/** The web feature's own fields: it draws in Pairz's web shell. */
export default { requires: ["web-shell"] } satisfies Partial<Feature>;
