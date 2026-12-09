// Moved to features/terminal-shell/: this file keeps the old entry point working until it goes,
// with the terminal host's own exports it always had.
export { terminalShell } from "../../terminal-shell/mod.ts";
export { terminal, type TerminalOptions } from "../../../hosts/terminal/host.tsx";
export { type Entry, Scrollback } from "../../../hosts/terminal/scrollback.tsx";
export { Part } from "../../../hosts/terminal/part.tsx";
export * from "../../terminal/contract.ts";
