/**
 * Who has been welcomed here (collection `welcome`, its `_id` the person's
 * id): home shows the app's welcome (the `welcome` resource's steps) to each
 * person once, the first time they come to it, and they've seen it once
 * they've gone through it or closed it. Changed only through `chat.welcomed`.
 *
 * Query `seen` `{}`, for front ends: whether the person asking has been
 * welcomed.
 */
import { defineCollection, people, personOf } from "../../../runtime/mod.ts";

interface WelcomeFields {
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<WelcomeFields>({
  queries: {
    seen: {
      description: "Whether the asker has been welcomed",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (welcomed, _params, ctx) => {
        const person = personOf(ctx.actor);
        return { seen: !person || !!await welcomed.findOne({ _id: person }) };
      },
    },
  },
});
