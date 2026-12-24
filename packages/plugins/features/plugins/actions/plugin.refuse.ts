/**
 * `plugin.refuse`: a no to what waits of a plugin brought from outside, by
 * who decides on it, or by who manages its space and would rather not. The
 * approved one, if there is one, goes on, and that version isn't brought
 * again by itself. With nothing waiting, the plugin is forgotten, once it
 * isn't installed.
 */
import { defineAction, inPerson } from "pairz";
import { importFor } from "../lib/outside/approve.ts";
import { refused } from "../lib/outside/get.ts";
import { changed } from "../lib/outside/imports.ts";
import { installsIn } from "../lib/record.ts";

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
      await changed(
        ctx,
        _id,
        (imports) =>
          imports.updateOne({ _id, "waiting.digest": waiting.digest }, {
            $set: { refused: waiting.version },
            $unset: { waiting: "" },
          }),
      );
      return { import: _id, state: "approved" };
    }
    await changed(ctx, _id, async (imports, db) => {
      // Read in the commit that forgets it: an install at the same moment comes before, or after.
      if ((await installsIn({ db }, { _id })).length) {
        throw refused("invalid", `“${record.title}” is installed here: remove it first.`);
      }
      await imports.deleteOne({ _id });
    });
    return { import: _id, state: "gone" };
  },
});
