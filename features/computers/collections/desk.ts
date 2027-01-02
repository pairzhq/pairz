/**
 * A computer's desk in a space: where that space's work happens on it (its
 * folder there). It's shared with the space's members (the `shared`
 * resource: `in`), who use it from the space, and whose agents do, in its
 * conversations. Its owner, whose computer it is, puts it there and takes
 * it away; a space's managers may take it away too. Who answers what an
 * agent asks on it (`answers`): the person the agent works for, or, when
 * its owner says so, always the owner. A space's `default` desk is the one
 * agents use when it has several.
 *
 * Its computer's name, whether it's online, and what it is are kept here
 * too, for the space's members: the computer itself is its owner's alone.
 */
import { defineCollection, people, personOf } from "../../../runtime/mod.ts";
import { isIn } from "../../spaces/contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface DeskFields {
  // The space.
  in: string;
  computer: string;
  // Whose computer it is.
  owner: string;
  name?: string;
  online: boolean;
  seen?: string;
  // What the machine is (see Info): its system, root, browser.
  info?: Record<string, unknown>;
  // Its folder there, under the computer's root.
  folder: string;
  // What its computer asks about, when it says (see computer.ts).
  approve?: ("terminal" | "jobs" | "writes")[];
  // What the app says of its computer, when it keeps it (see computer.ts).
  status?: { kind: string; state?: string; size?: string; [field: string]: unknown };
  // Who answers what an agent asks here: whom it works for, or the owner.
  answers: "asker" | "owner";
  // The one agents use, when the space has several.
  default?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<DeskFields>({
  indexes: [["in"], ["computer"]],
  queries: {
    /**
     * A space's computers: its default first, then those online. In the org's page (`"*"`), those
     * of every space the asker reaches but Personal ones.
     */
    here: {
      description: "A space's computers: its default first, then those online",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (desks, params) =>
        desks.find({ in: isIn((params as { in: string }).in) }, {
          sort: { default: -1, online: -1, name: 1 },
        }),
    },
    /** Where one of the asker's computers works: its desks in the spaces they reach. */
    of: {
      description: "Where one of the asker's computers works: its desks in the spaces they reach",
      allow: people,
      run: (desks, params, ctx) =>
        desks.find({
          computer: (params as { computer: string }).computer,
          owner: personOf(ctx.actor) ?? "",
        }, { sort: { at: 1 } }),
    },
  },
});

export type Desk = DeskFields & { _id: string };
