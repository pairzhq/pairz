/**
 * Access requests: someone (usually through their agent) asks to be let into
 * a space. Its managers see them and grant or deny them.
 */
import { defineCollection, people } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface RequestFields {
  space: string;
  // Who would be let in: `person:ana`.
  member: string;
  // Who asked for them: an agent, or themselves.
  by?: string;
  reason?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RequestFields>({
  indexes: [["space"], ["member"]],
  queries: {
    /** Requests waiting on the actor: for spaces they manage, oldest first. */
    open: {
      description: "Requests waiting on the asker: for spaces they manage, oldest first",
      allow: people,
      run: (requests) => requests.find({}, { sort: { at: 1 } }),
    },
  },
});

export type Request = RequestFields & { _id: string };
