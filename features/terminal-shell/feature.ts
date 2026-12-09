/**
 * The terminal's front end, for the process that draws: the `shell` View
 * (what's open, the scrollback, where you type), where you type's prompt,
 * and the View any kind without its own falls back to. Add it beside the
 * terminal's data (the `terminal` feature, in every process) and the
 * features' own terminal front ends; the host (`hosts/terminal`) draws it:
 *
 * ```ts
 * const runtime = await createRuntime({ store, features: [...app, terminalShell, chatTerminal] });
 * await terminal({ runtime, me: "ana" });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["terminal"] } satisfies Partial<Feature>;
