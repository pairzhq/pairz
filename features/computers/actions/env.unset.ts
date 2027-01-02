/**
 * `env.unset` `{ in, name, app? }`: takes away the variable that has this
 * list of spaces (or an app's own); `{ in, app }`, all of an app's own. Their
 * published apps start again without it (see lib/app-env.ts). Who manages
 * every space that has it does, or the system; taking one space off it is
 * `seen.set`'s.
 */
import { defineAction, invalid, people } from "../../../runtime/mod.ts";
import type { EnvVar } from "../collections/envVar.ts";
import { appsEnvOf } from "../lib/app-env.ts";
import { envList, mustManage, varOf } from "../lib/env.ts";

export default defineAction({
  description: "Takes a variable or secret away from spaces' environment (or an app's own)",
  allow: people,
  run: async (ctx, input: {
    in: string | string[];
    // What it's called: what the web checks as it's typed (`ENV_NAME`, lib/web/environment.ts).
    /**
     * @pattern ^[A-Z_][A-Z0-9_]*$
     * @maxLength 128
     */
    name?: string;
    app?: string;
  }) => {
    const { name, app } = input;
    const list = await envList(ctx, input.in);
    await mustManage(ctx, list);
    const system = ctx.as();
    const vars = system.db.collection<EnvVar>("envVar");
    let removed: boolean;
    if (name === undefined) {
      if (!app) throw invalid("Say which variable, or whose (an app's)");
      removed = (await vars.deleteMany({ in: list[0], app })).deletedCount > 0;
    } else {
      const found = await varOf(system, { list, name, ...(app ? { app } : {}) });
      removed = !!found && (await vars.deleteOne({ _id: found._id })).deletedCount > 0;
    }
    if (removed) await appsEnvOf(ctx, list);
    return { removed };
  },
});
