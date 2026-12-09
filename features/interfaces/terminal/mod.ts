// Moved to features/terminal/: this file keeps the old entry points working until they go. Its
// feature by its old name; the new entry calls it `terminal`, which here is the host's function.
export { default, terminal as terminalFeature } from "../../terminal/mod.ts";
export * from "../../terminal/contract.ts";
