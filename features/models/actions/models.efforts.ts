/**
 * `models.efforts` `{ model }`: the efforts the catalog says a model takes
 * (`none` first when its reasoning can be turned off), `[]` when it doesn't
 * reason, null when the catalog doesn't say: for whoever sets one on a model
 * chosen elsewhere. Only the configuration: nothing is read.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { loadCatalog, type ModelRef, resolve } from "../lib/choice.ts";
import type { ModelInput } from "../lib/request.ts";

export default defineAction({
  description: "The efforts the catalog says a model takes; null when it doesn't say",
  record: false,
  run: async (ctx, input: { model: ModelInput }) => {
    await loadCatalog();
    const [first] = resolve(ctx.resources, input.model as ModelRef);
    const reasoning = first?.info?.reasoning;
    if (reasoning === false) return [];
    if (!reasoning?.effort) return null;
    return [...(reasoning.toggle ? ["none"] : []), ...reasoning.effort];
  },
});
