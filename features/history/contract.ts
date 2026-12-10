/**
 * The history feature's contract: what other features and apps may import:
 * its settings (the `history` resource) and the shapes of its documents, a
 * thread's outline (`outline`) and its summary lines (`summary`). They reach
 * the rest by name: its collections, its Views (`history`, which replaces
 * chat's; `history.since`; `summary`) and its tool (`zoom`).
 */
export type { HistorySettings } from "./lib/settings.ts";
export type { Outline } from "./collections/outline.ts";
export type { Summary } from "./collections/summary.ts";
