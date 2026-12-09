/**
 * Orgs, as the directory routes them: a name, a kind (`personal` for the one
 * everyone has, `team` for those people make), who made it, and where its
 * rows live (`placement`: the schema it shares, or has to itself). An org's
 * own data (its people's roles, its spaces) lives in the org, never here.
 * `summary` is what the org last reported, for the platform console.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface OrgFields {
  name: string;
  kind: "personal" | "team";
  // Who made it (a person, by their sign-in id).
  by: string;
  placement: { schema: string; [field: string]: unknown };
  // A suspended org lets nobody in.
  suspended?: boolean;
  summary?: {
    people?: number;
    spaces?: number;
    active?: string;
    at?: string;
    [field: string]: unknown;
  };
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type Org = OrgFields & { _id: string };

export default defineCollection<OrgFields>({
  indexes: [["by"]],
  queries: {
    /**
     * An org as the directory opens it (its name, kind, placement, and
     * whether it's suspended), or null. The system's: the directory's routes
     * ask it for every request they forward, and the app, to open an org.
     */
    info: {
      description: "An org as the directory opens it: its name, kind, placement, if suspended",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (orgs, params) => {
        const found = await orgs.findOne({ _id: String((params as { org: string }).org ?? "") });
        return found
          ? {
            id: found._id,
            name: found.name,
            kind: found.kind,
            placement: found.placement,
            ...(found.suspended ? { suspended: true } : {}),
          }
          : null;
      },
    },
  },
});
