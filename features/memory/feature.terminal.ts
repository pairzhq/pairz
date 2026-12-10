/**
 * Memory's terminal front end: how a memory looks there, and `/memories`.
 * Add it beside `memory` where the terminal draws.
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["memory", "terminal-shell"] } satisfies Partial<Feature>;
