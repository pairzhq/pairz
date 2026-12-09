/**
 * The terminal feature: a command line's data, built from the same primitives
 * as everything else, which every process has: where each person is
 * (`shell`), what their commands printed (`output`, kept in memory), and the
 * Actions that change them (`shell.set`, `shell.print`). Its front end, for
 * the process that draws, is the terminal-shell feature (the `shell` View); the host that
 * draws it with Ink is `hosts/terminal`. Features bring their own terminal
 * front ends the same way (chat's, memory's, usage's `terminal.ts`).
 */
import type { Feature } from "../../runtime/mod.ts";

export default {} satisfies Partial<Feature>;
