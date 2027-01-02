/**
 * `plugin.check`: looks now for something newer than a plugin brought from
 * outside: a later commit of its folder, a later version of its server.
 * Found, it waits for a yes (`plugin.imported` says what's different), and
 * nothing changes until then.
 */
import { defineAction, inPerson } from "pairz";
import { byOf } from "../lib/answers.ts";
import { importFor } from "../lib/outside/approve.ts";
import { renew } from "../lib/outside/bring.ts";
import { listedImports } from "../lib/outside/reading.ts";

export default defineAction({
  description: "Looks for a newer version of a plugin brought from outside",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    import: string;
  }) => {
    const { record } = await importFor(ctx, input.import);
    const [listed] = await listedImports(ctx, [await renew(ctx, record, byOf(ctx))]);
    const { state, version, problem, gone } = listed;
    return {
      import: input.import,
      state,
      version,
      ...(problem ? { problem } : {}),
      ...(gone ? { gone } : {}),
    };
  },
});
