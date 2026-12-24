/**
 * What the org starts with: one document, `org`, written once, the first time
 * the org opens, and gone by from then on (lib/start.ts). An org from before
 * it had one is marked so (`before`), and starts with nothing by itself. Read
 * and written as the system.
 *
 * Its query `mine`, for front ends: what the org started with, as the asker
 * reads it, and what they could add (`Started`), live as an install goes.
 */
import { defineCollection, type Infer, people } from "pairz";
import type { Started } from "../contract.ts";
import type { SCOPE } from "../lib/state.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface StartFields {
  // The plugin, chosen once: a partner's (their name for people, `partner`) or the app's; none,
  // the org starts with none.
  plugin?: string;
  scope?: Infer<typeof SCOPE>;
  // The app's, for the whole org, beside a partner's that's only for a space.
  team?: string;
  partner?: string;
  // Where it goes, for one that's installed in a space: the first one there was.
  space?: string;
  // From before orgs started with one.
  before?: boolean;
  // Nothing is left to do.
  done?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<StartFields>({
  events: false,
  queries: {
    mine: {
      description: "What the org started with, and what the asker could add where they are",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (_starts, params, ctx) => ctx.call<Started>("plugin.started", params ?? {}),
    },
  },
});

export type Start = StartFields & { _id: string };
