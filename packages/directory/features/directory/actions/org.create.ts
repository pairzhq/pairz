/**
 * `org.create`: a new org (everyone's personal one, or a team's), its maker
 * in it as its owner, placed in the shared schema. The system's: the
 * directory's routes call it once they know who's asking (their directory
 * session).
 *
 * `partner` is whose link brought them (what their browser says: its cookie,
 * see lib/partners.ts), kept on the org for good: nothing changes it after. A
 * name that's nobody's, or whose link ended, makes the org as if there were
 * none; a personal org made before keeps what it had.
 */
import { defineAction } from "pairz";
import type { Org } from "../collections/org.ts";
import type { Partner } from "../collections/partner.ts";
import { placementOf } from "../lib/settings.ts";

export default defineAction({
  description: "Makes an org (personal or a team's); its maker belongs as its owner",
  run: async (ctx, input: {
    name: string;
    kind?: "personal" | "team";
    by: string;
    id?: string;
    partner?: string;
  }) => {
    const kind = input.kind ?? "team";
    if (kind === "personal") {
      const had = await ctx.db.collection<Org>("org").findOne({ by: input.by, kind });
      if (had) return { org: had._id, created: false };
    }
    const id = input.id ?? `${kind === "personal" ? "p" : "o"}-${crypto.randomUUID().slice(0, 12)}`;
    const at = new Date().toISOString();
    await ctx.transaction(async (tx) => {
      const partner = input.partner !== undefined &&
        await tx.db.collection<Partner>("partner").findOne({
          _id: input.partner,
          ended: { $exists: false },
        });
      await tx.db.collection("org").insertOne({
        _id: id,
        name: input.name,
        kind,
        by: input.by,
        placement: placementOf(ctx, id),
        ...(partner ? { partner: partner._id } : {}),
        at,
      });
      await tx.db.collection("membership").insertOne({
        _id: `${id}|${input.by}`,
        org: id,
        person: input.by,
        role: "owner",
        at,
      });
    });
    return { org: id, created: true };
  },
});
