/**
 * Memory's terminal front end: how a memory looks there, and `/memories`.
 * Add it beside `memory` where the terminal draws.
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { commands } from "./resources/commands.ts";
import { memoryLine } from "./views/terminal/memory.ts";

export const memoryTerminal: Feature = defineFeature({
  name: "memory-terminal",
  requires: ["memory", "terminal-shell"],
  views: { "terminal.memory": memoryLine },
  resources: { commands },
});
