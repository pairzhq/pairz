/** `embeddings.embed`: vectors for texts. Unrecorded: in a job, a query or a View it runs inline. */
import { defineAction } from "../../../runtime/mod.ts";
import type { ModelRef } from "../lib/choice.ts";
import { embed as embedText } from "../lib/embed.ts";

export default defineAction({
  description: "Vectors for texts",
  record: false,
  // Hand-written: a model is a string or an object, a type union without null.
  input: {
    type: "object",
    properties: {
      model: { type: ["string", "object"] },
      input: { type: "array", items: { type: "string" }, minItems: 1 },
      tags: { type: "object", additionalProperties: { type: "string" } },
    },
    required: ["model", "input"],
    additionalProperties: false,
  },
  run: (ctx, input) =>
    embedText(ctx, {
      model: input.model as ModelRef,
      input: input.input,
      tags: input.tags as Record<string, string> | undefined,
    }),
});
