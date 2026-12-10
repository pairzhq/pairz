/**
 * `env.unset` `{ in, name, app? }`: takes a variable away from a space's
 * environment (or an app's own); `{ in, app }`, all of an app's own (it was
 * taken down). Its managers do, or the system.
 */
import { defineAction, invalid, people } from "../../../runtime/mod.ts";
import { envId, mustManage } from "../lib/env.ts";

export default defineAction({
  description: "Takes a variable or secret away from a space's environment (or an app's own)",
  allow: people,
  run: async (ctx, input: {
    in: string;
    // What it's called: what the web checks as it's typed (`ENV_NAME`, lib/web/environment.ts).
    /**
     * @pattern ^[A-Z_][A-Z0-9_]*$
     * @maxLength 128
     */
    name?: string;
    app?: string;
  }) => {
    await mustManage(ctx, input.in);
    const vars = ctx.as().db.collection("envVar");
    if (input.name === undefined) {
      if (!input.app) throw invalid("Say which variable, or whose (an app's)");
      const { deletedCount } = await vars.deleteMany({ space: input.in, app: input.app });
      return { removed: deletedCount > 0 };
    }
    const { deletedCount } = await vars.deleteOne({ _id: envId(input.in, input.name, input.app) });
    return { removed: deletedCount > 0 };
  },
});
