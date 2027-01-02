/**
 * `space.keep`: a space the app declares (see lib/declared.ts), made, or
 * kept, as declared: its name, and who answers there (the first of its
 * agents, unless its people chose). Nothing changes when it's as declared already;
 * a space the app doesn't declare is left alone. Trusted code calls it when
 * it needs the space (a line the app declares, before its first chat).
 *
 * A space with that id that the app didn't make (a person's, made before the
 * app declared it) is refused, not adopted: its members would get what the
 * app keeps there. Give the declared space another id, or archive that one.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Space } from "../collections/space.ts";
import { declaredOf } from "../lib/declared.ts";

export default defineAction({
  description: "Makes or keeps a space the app declares, as declared",
  run: async (ctx, input: {
    /** @minLength 1 */
    id: string;
  }) => {
    const declared = declaredOf(ctx, input.id);
    if (!declared) return { space: null };
    const system = ctx.as();
    const agents = declared.agents ?? [];
    const spaces = system.db.collection<Space>("space");
    const space = await spaces.findOne({ _id: input.id });
    if (space && !space.declared) {
      throw Object.assign(
        new Error(
          `Space "${input.id}" was made by a person, so it can't be the app's: declare another id.`,
        ),
        { code: "conflict" },
      );
    }
    const answers = space?.agent === null || (space?.agent && agents.includes(space.agent))
      ? space.agent
      : agents[0];
    if (space?.declared && space.name === declared.name && space.agent === answers) {
      return { space: input.id };
    }
    await spaces.updateOne({ _id: input.id }, {
      $set: {
        name: declared.name,
        kind: "shared",
        declared: true,
        ...(answers !== undefined ? { agent: answers } : {}),
      },
    }, { upsert: true });
    return { space: input.id };
  },
});
