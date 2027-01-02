/**
 * `mcp.upgradePersonal`: until 1.0.0-rc.136 one person's own integrations were in no space. They're
 * in their Personal space now (lib/seen.ts), so whoever has one and never opened the app's own has
 * it made, as opening it would. It runs once per store, as the owner first starts with it, before
 * anything else runs (one of mcpClient's `upgrades`: a deploy), and logs how many. Safe to run again.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { personalOf } from "../../spaces/contract.ts";
import { servers } from "../lib/catalog.ts";
import { connections } from "../lib/session.ts";

export default defineAction({
  description: "Makes the Personal space of who has integrations of their own, where there's none",
  // No `allow`: only the system calls it, as an upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const { db } = ctx.as();
    const personal = { in: { $elemMatch: { $regex: "^personal:" } } };
    const people = new Set([
      ...(await servers(ctx).find(personal, { projection: { by: 1 } })).map((doc) => doc.by),
      ...(await connections(ctx).find(personal, { projection: { person: 1 } }))
        .map((doc) => doc.person),
    ]);
    let made = 0;
    for (const id of people) {
      if (await db.collection("space").findOne({ _id: personalOf(id) })) continue;
      // Someone who left has nothing here to use, until they come back and open it.
      if (!await db.collection("member").findOne({ member: `person:${id}` })) continue;
      await ctx.as({ kind: "person", id }).call("space.personal", {});
      made++;
    }
    if (made) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "mcp.upgradePersonal",
        spaces: made,
        at: new Date().toISOString(),
      }));
    }
    return { made };
  },
});
