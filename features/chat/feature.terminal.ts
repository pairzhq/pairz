/**
 * Chat's terminal front end, for the process that draws the terminal: how a
 * conversation, a message, its author and a reply being written look there,
 * chat's commands, and what agents wait on you for, just above where you
 * type (`approvals`). Add it beside `chat` (which every process has):
 *
 * ```ts
 * features: [...app, terminalShell, chatTerminal]
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default {
  requires: ["chat", "terminal-shell"],
} satisfies Partial<Feature>;
