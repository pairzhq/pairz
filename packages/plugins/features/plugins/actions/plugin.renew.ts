/**
 * `plugin.renew`: looks for something newer than each plugin from outside
 * that's approved, once a day (its schedule), one after another. What's
 * found waits for a yes, as if someone had brought it.
 */
import { defineAction } from "pairz";
import { renew } from "../lib/outside/bring.ts";
import { settingsOf } from "../lib/outside/get.ts";
import { importsOf } from "../lib/outside/imports.ts";

export default defineAction({
  description: "Looks for newer versions of the plugins brought from outside",
  // No `allow`: only the system calls it.
  run: async (ctx, _: Record<string, never>) => {
    if (!settingsOf(ctx)) return { looked: 0 };
    const all = (await importsOf(ctx).find({})).filter((one) => one.approved && !one.gone);
    for (const record of all) await renew(ctx, record, "system");
    return { looked: all.length };
  },
});
