/**
 * Plugins' contract (`@pairz/plugins/contract`): the shapes of a plugin, of
 * its `plugin.json` and of an install record, and what checks one against an
 * app (`check`, `appOf`), for features built on them and for tests. The rest
 * is reached by name, through the runtime (`plugin.install`…).
 */
export * from "./features/plugins/contract.ts";
