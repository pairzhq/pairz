/**
 * `plugin.refuse`: a no to what waits of a plugin brought from outside, by
 * who decides on it, or by who manages its space and would rather not. The
 * approved one, if there is one, goes on, and that version isn't brought
 * again by itself. With nothing waiting, the plugin is forgotten, once it
 * isn't installed.
 */
import { defineAction, inPerson } from "pairz";
import type { Install } from "../contract.ts";
import { importFor } from "../lib/outside/approve.ts";
import { refused } from "../lib/outside/get.ts";
import { importsOf, tidy } from "../lib/outside/imports.ts";
import { installsOf } from "../lib/record.ts";

export default defineAction({
  description: "Refuses what waits of a plugin brought from outside, or forgets the plugin",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    import: string;
  }) => {
    const { import: _id } = input;
    const { record } = await importFor(ctx, _id);
    const { waiting, approved } = record;
    if (waiting && approved) {
      await importsOf(ctx).updateOne({ _id, "waiting.digest": waiting.digest }, {
        $set: { refused: waiting.version },
        $unset: { waiting: "" },
      });
      await tidy(ctx, await importsOf(ctx).findOne({ _id }) ?? undefined, _id);
      return { import: _id, state: "approved" };
    }
    const install = await installsOf(ctx.as()).findOne({ _id }) as Install | null;
    if (approved && install && install.state !== "removed") {
      throw refused("invalid", `“${record.title}” is installed here: remove it first.`);
    }
    await importsOf(ctx).deleteOne({ _id });
    await tidy(ctx, undefined, _id);
    return { import: _id, state: "gone" };
  },
});
