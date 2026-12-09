/**
 * Spaces' terminal front end: how spaces look there, and its commands for spaces, members, agents,
 * invitations and requests to join (`/spaces`, `/space`, `/work`, `/invite`, `/remove`, `/agents`,
 * `/agent`, `/default`, `/invitations`, `/accept`, `/decline`, `/requests`, `/grant`, `/deny`).
 * Add it beside `spaces` where the terminal draws.
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { commands } from "./resources/commands.ts";
import { spacesView } from "./views/terminal/spaces.ts";

export const accessTerminal: Feature = defineFeature({
  name: "spaces-terminal",
  requires: ["spaces", "terminal-shell"],
  views: { "terminal.spaces": spacesView },
  resources: { commands },
});
