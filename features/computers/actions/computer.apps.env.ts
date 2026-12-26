/**
 * `computer.apps.env` `{ in, after }`: gives a space's published apps their
 * environment as it is now (see lib/app-env.ts). Its timer calls it
 * (`appsEnvSoon`), `after` ms after what called for it. An app nothing serves
 * yet may be on its way up (its job was just replaced): it's looked for again,
 * later each time, for about a minute.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Preview } from "../collections/preview.ts";
import { appsEnvSoon, giveEnv } from "../lib/app-env.ts";

/** The longest it waits to look again. */
const MOST_MS = 32_000;

export default defineAction({
  // No `allow`: its timer calls it, as the system.
  run: async (ctx, input: { in: string; after: number }) => {
    const apps = await ctx.as().db.collection<Preview>("preview").find({
      space: input.in,
      name: { $exists: true },
    });
    let missing = false;
    for (const app of apps) {
      try {
        if (await giveEnv(ctx, app) === "no job") missing = true;
      } catch (error) {
        // One app's trouble isn't the others'.
        console.error(
          `computers: giving ${app.name} its environment:`,
          error instanceof Error ? error.message : error,
        );
      }
    }
    if (missing && input.after < MOST_MS) await appsEnvSoon(ctx, input.in, input.after * 2);
    return null;
  },
});
