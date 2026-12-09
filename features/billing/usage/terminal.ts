/**
 * Usage's terminal front end: how totals look there, and `/usage`. Add it
 * beside `usage()` where the terminal draws.
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { commands } from "./resources/commands.ts";
import { totalsView } from "./views/terminal/totals.ts";

export const usageTerminal: Feature = defineFeature({
  name: "usage-terminal",
  requires: ["usage", "terminal-shell"],
  views: { "usage.totals": totalsView },
  resources: { commands },
});
