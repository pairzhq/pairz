/**
 * A device's push subscription: one per browser a person turned
 * notifications on in (`_id`, from its endpoint), whose (`person`), a word
 * for the device (`device`: "iPhone", "Mac"), and when it was saved. The
 * endpoint and the browser's keys are private fields: no actor's read, no
 * View and no event gets them, only this feature's Actions (whoever holds an
 * endpoint and its keys can send to that device). The query `mine` lists the
 * person's own devices, never their endpoints.
 */
import { defineCollection, people, personOf } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface SubscriptionFields {
  person: string;
  // A word for the device: "iPhone", "Mac".
  device?: string;
  at: string;
  // Open: the endpoint and the browser's keys are private fields, out of its schema.
  [field: string]: unknown;
}

export default defineCollection<SubscriptionFields>({
  private: ["endpoint", "keys"],
  queries: {
    /** `mine` `{}`: the person's devices with notifications on: each one's id, word and date. */
    mine: {
      description: "The asker's devices with notifications on: each one's id, word and date",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (subscriptions, _params, ctx) => {
        const person = personOf(ctx.actor);
        if (!person) return [];
        const found = await subscriptions.find({ person }) as SubscriptionDoc[];
        return found.map((s) => ({
          id: s._id,
          ...(s.device ? { device: s.device } : {}),
          at: s.at,
        }));
      },
    },
  },
});

export type SubscriptionDoc = {
  _id: string;
  person: string;
  device?: string;
  at: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
};
