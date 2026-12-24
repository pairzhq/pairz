/**
 * `plugin.imported`: a plugin brought from outside, whole, as it's read
 * before a yes: every instruction and file, where it's from, what it
 * reaches, what was left out, and what's different from the approved one
 * (lib/outside/reading.ts). For who decides on it or manages its space.
 * Unrecorded.
 */
import { defineAction, people } from "pairz";
import { importFor } from "../lib/outside/approve.ts";
import { readImport } from "../lib/outside/reading.ts";

export default defineAction({
  description: "Shows a plugin brought from outside whole, to be read before it's approved",
  record: false,
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    import: string;
  }) => {
    const { record, ...who } = await importFor(ctx, input.import);
    return await readImport(ctx, record, who);
  },
});
