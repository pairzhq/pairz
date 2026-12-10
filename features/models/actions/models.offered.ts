/** `models.offered`: what a person can choose an agent's model from (see lib/offered.ts). */
import { defineAction, people } from "../../../runtime/mod.ts";
import { offer } from "../lib/offered.ts";

export default defineAction({
  description: "The providers and models an agent can be given",
  record: false,
  allow: people,
  run: (ctx, input: {
    provider?: string;
    /** @maxLength 100 */
    search?: string;
    model?: string;
    // As a model people's turns run on their plans first: each with the plans that run it.
    plans?: boolean;
  }) => offer(ctx, input),
});
