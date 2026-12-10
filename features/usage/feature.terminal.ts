/**
 * Usage's terminal front end: how totals look there, and `/usage`. Add it
 * beside `usage()` where the terminal draws.
 */
import type { Feature } from "../../runtime/mod.ts";

export default {
  requires: ["usage", "terminal-shell"],
} satisfies Partial<Feature>;
