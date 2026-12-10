/**
 * `image.generate`: images from a prompt and, if given, images to work from
 * (see lib/image.ts). Recorded: it costs and takes a while, so a job
 * that runs again finds its call done instead of paying twice. Its answer
 * names the images kept (the `image` collection), never their content.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { ModelRef } from "../lib/choice.ts";
import { generateImages, type ImageReference } from "../lib/image.ts";
import type { ModelInput } from "../lib/request.ts";

export default defineAction({
  description: "Images from a prompt and images to work from, kept and named by id",
  run: (ctx, { model, references, tags, ...rest }: {
    model: ModelInput;
    /** @minLength 1 */
    prompt: string;
    // An image made here (`id`), a document the caller may read (`id`, `collection`), or inline
    // (`data`).
    /** @maxItems 14 */
    references?: {
      /** @minLength 1 */
      id?: string;
      /** @minLength 1 */
      collection?: string;
      /** @minLength 1 */
      data?: string;
      type?: string;
    }[];
    /**
     * @integer
     * @minimum 1
     * @maximum 4
     */
    count?: number;
    /** @pattern ^[0-9]+:[0-9]+$ */
    aspectRatio?: string;
    /** @minLength 1 */
    size?: string;
    // What it's for (thread, space, purpose…): its usage record's tags, and its images'.
    tags?: Record<string, string>;
  }) =>
    generateImages(ctx, {
      ...rest,
      model: model as ModelRef,
      ...(references ? { references: references as ImageReference[] } : {}),
      ...(tags ? { tags: tags as Record<string, string> } : {}),
    }),
});
