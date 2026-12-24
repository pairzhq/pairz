/**
 * Orgs, as the directory routes them: a name, a kind (`personal` for the one
 * everyone has, `team` for those people make), who made it, and where its
 * rows live (`placement`: the schema it shares, or has to itself). An org's
 * own data (its people's roles, its spaces) lives in the org, never here.
 * `summary` is what the org last reported, for the platform console.
 */
import { defineCollection } from "pairz";
import { toldOf } from "../lib/partners.ts";
import type { Partner } from "./partner.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface OrgFields {
  name: string;
  kind: "personal" | "team";
  // Who made it (a person, by their sign-in id).
  by: string;
  placement: { schema: string; [field: string]: unknown };
  // A suspended org lets nobody in.
  suspended?: boolean;
  // The partner whose link brought it (its link's name): said as it's made, never changed.
  partner?: string;
  // Made by someone of that partner's own org: it starts as its others do, and gives it no share.
  own?: true;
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
  indexes: [["by"], ["partner"]],
  queries: {
    /**
     * An org as the directory opens it (its name, kind, placement, whether
     * it's suspended, and the partner that brought it, as that stands now),
     * or null. The system's: the directory's routes ask it for every request
     * they forward, and the app, to open an org.
     */
    info: {
      description:
        "An org as the directory opens it: its name, kind, placement, if suspended, its partner",
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (orgs, params, ctx) => {
        const found = await orgs.findOne({ _id: String((params as { org: string }).org ?? "") });
        const partner = found?.partner
          ? await ctx.db.collection<Partner>("partner").findOne({ _id: found.partner })
          : null;
        return found
          ? {
            id: found._id,
            name: found.name,
            kind: found.kind,
            placement: found.placement,
            ...(found.suspended ? { suspended: true } : {}),
            ...(partner ? { partner: toldOf(partner, found.own) } : {}),
          }
          : null;
      },
    },
  },
});
