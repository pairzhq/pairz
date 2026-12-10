/** `models.keyable`: whether a key can be brought for a provider. */
import { defineAction } from "../../../runtime/mod.ts";
import { keyable, loadCatalog } from "../lib/choice.ts";

export default defineAction({
  description: "Whether a key can be brought for a provider",
  record: false,
  run: async (_ctx, input: { provider: string }) => {
    await loadCatalog();
    return keyable(input.provider);
  },
});
