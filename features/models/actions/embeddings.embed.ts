/** `embeddings.embed`: vectors for texts. Unrecorded: in a job, a query or a View it runs inline. */
import { defineAction } from "../../../runtime/mod.ts";
import type { ModelRef } from "../lib/choice.ts";
import { embed as embedText } from "../lib/embed.ts";

export default defineAction({
  description: "Vectors for texts",
  record: false,
  run: (ctx, input: {
    model: string | Record<string, unknown>;
    /** @minItems 1 */
    input: string[];
    tags?: Record<string, string>;
  }) =>
    embedText(ctx, {
      model: input.model as ModelRef,
      input: input.input,
      tags: input.tags as Record<string, string> | undefined,
    }),
});
