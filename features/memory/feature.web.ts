/**
 * Memory's web front end, for the browser: what agents remember (the
 * `memories` View, as the terminal's `/memories` lists it: ★ for core
 * memories, always in mind). With spaces' front end, it's a space's
 * Memories tab: what was learned there (spaces' `spaceTabs` resource, named
 * here); at `/memories`, everything. Each memory moves to another space,
 * from its menu or the command palette (the web shell's `palette`), through
 * spaces' picker (`space.pick`, by name). Add it beside the web shell.
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["memory", "web-shell"] } satisfies Partial<Feature>;
