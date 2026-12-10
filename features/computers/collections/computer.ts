/**
 * Computers people connected: one per machine, its owner's alone. Its secret
 * is kept only as a hash, and once in the clear (`pending`) until the
 * computer has it. Where it works, and for whom, are its desks: one per
 * space, with a folder of its own there (see desk.ts).
 */
import { defineCollection, people } from "../../../runtime/mod.ts";
import { costOf } from "../lib/cost.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ComputerFields {
  // The person whose machine it is.
  owner: string;
  name?: string;
  // Its secret's SHA-256.
  secret: string;
  // Its secret, until it's been told it.
  pending?: string;
  online: boolean;
  // When it last came or went.
  seen?: string;
  // What the machine is, as it said when it came (see Info).
  info?: Record<string, unknown>;
  // What an agent asks its person before doing here, in place of the settings' `approve`: a
  // computer of its own the app hosts (a cloud computer, isolated) asks nothing. Publishing is
  // always asked.
  approve?: ("terminal" | "jobs" | "writes")[];
  // What the app says of a computer it keeps (a cloud computer, set with `computer.mark`): its
  // kind, how it is (`state`: asleep, awake…) and its size; every desk of it shows the same, so a
  // space's members see it.
  status?: { kind: string; state?: string; size?: string; [field: string]: unknown };
  // The plans' CLIs it runs agents' model calls on, by engine (`claude`, `codex`, `antigravity`,
  // `grok`, `cursor`), as it last said (see lib/engines.ts): installed, signed in, as whom, the
  // models its plan runs (where it lists them), and when.
  engines?: Record<string, unknown>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ComputerFields>({
  private: ["secret", "pending"],
  queries: {
    /** The asker's computers, the most recently seen first. */
    mine: {
      description: "The asker's computers, the most recently seen first",
      allow: people,
      run: (computers) => computers.find({}, { sort: { seen: -1 } }),
    },
    /**
     * What one of the asker's computers the app keeps costs them
     * (`{ computer }`), or a new one (`{}`): `ComputerCost`, or null when the
     * app prices none (see lib/cost.ts).
     */
    cost: {
      description: "What a computer the app keeps costs the asker: one of theirs, or a new one",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (computers, params, ctx) =>
        costOf(
          ctx,
          computers as { findOne(filter: { _id: string }): Promise<Computer | null> },
          (params as { computer?: string } | undefined)?.computer,
        ),
    },
  },
});

export type Computer = ComputerFields & { _id: string };
