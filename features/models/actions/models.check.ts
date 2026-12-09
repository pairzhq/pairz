/**
 * `models.check`: whether a model can be called as configured (its provider,
 * adapter and settings), for a port. Other features' startup checks ask it
 * about the models they're configured with, so a mistake stops the runtime
 * from starting. For `llm`, it answers the models a choice would try, in
 * order (`"provider/model"`): with a person's plans (`harnesses`), each
 * model on theirs before its API, or every plan first (`plansFirst`).
 * Only the configuration: nothing is read.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { loadCatalog, type ModelRef } from "../lib/choice.ts";
import { embedder } from "../lib/embed.ts";
import { chooseModels } from "../lib/generate.ts";
import { imagers } from "../lib/image.ts";
import { transcribers } from "../lib/transcribe.ts";

export default defineAction({
  description: "Throws what's wrong with a model for a port; for llm, the models it would try",
  record: false,
  // Hand-written: a model is a string, an object or a list, a type union without null.
  input: {
    type: "object",
    properties: {
      model: { type: ["string", "object", "array"] },
      port: { enum: ["llm", "embeddings", "transcription", "image"] },
    },
    required: ["model", "port"],
    additionalProperties: false,
  },
  run: async (ctx, input) => {
    await loadCatalog();
    const model = input.model as ModelRef;
    if (input.port === "llm") return chooseModels(ctx, model).map((m) => m.id);
    if (input.port === "embeddings") embedder(ctx, model);
    else if (input.port === "image") imagers(ctx, model);
    else transcribers(ctx, model);
  },
});
