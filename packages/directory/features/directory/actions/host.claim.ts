/**
 * `host.claim` `{ org, host, target?, preview? }`: the host is the org's
 * (again: its target changes); refused when it's another org's. A name,
 * `<name>.*`, claims that first label on every domain (see
 * collections/orgHost.ts). The system's: `directoryMember` has checked the
 * host isn't the app's own.
 */
import { defineAction, forbidden } from "pairz";
import type { OrgHost } from "../collections/orgHost.ts";
import type { Claiming } from "../lib/hosts.ts";

export default defineAction({
  description: "Makes a host an org's (its requests go to the org's routes, or to a target)",
  run: async (ctx, input: Claiming & { target?: string; preview?: string }) => {
    const hosts = ctx.db.collection<OrgHost>("orgHost");
    const had = await hosts.findOne({ _id: input.host });
    if (had && had.org !== input.org) throw forbidden(`${input.host} is another org's.`);
    const kept = {
      ...(input.target ? { target: input.target } : {}),
      ...(input.preview ? { preview: input.preview } : {}),
    };
    if (had) {
      const gone = Object.fromEntries(
        (["target", "preview"] as const).filter((k) => !(k in kept)).map((k) => [k, ""]),
      );
      await hosts.updateOne({ _id: input.host }, {
        ...(Object.keys(kept).length ? { $set: kept } : {}),
        ...(Object.keys(gone).length ? { $unset: gone } : {}),
      });
    } else {
      await hosts.insertOne({
        _id: input.host,
        org: input.org,
        ...kept,
        at: new Date().toISOString(),
      });
    }
    return { host: input.host, org: input.org, ...(input.target ? { target: input.target } : {}) };
  },
});
