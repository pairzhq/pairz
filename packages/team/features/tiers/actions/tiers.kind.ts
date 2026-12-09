/**
 * `tiers.kind` `{ kind?, title, base }`: a kind of work of the org's own,
 * starting from one of the app's (its chain in every tier, until changed).
 * By its owners and admins, in person.
 */
import { defineAction, inPerson, invalid } from "pairz";
import { nameFor, runsOrg } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";
import { appKindsOf } from "../lib/tiers.ts";

export default defineAction({
  description: "Adds or renames a kind of work of the org's own",
  allow: inPerson,
  run: async (ctx, input: {
    kind?: string;
    /**
     * @minLength 1
     * @maxLength 40
     */
    title: string;
    /** @maxLength 200 */
    description?: string;
    base: string;
  }) => {
    await runsOrg(ctx, "change its kinds of work");
    const app = appKindsOf(ctx);
    if (!app[input.base]) throw invalid(`"${input.base}" isn't one of the app's kinds of work.`);
    const { kinds } = await orgTiersOf(ctx.as());
    const kind = input.kind && !app[input.kind]
      ? input.kind
      : nameFor(input.title, (name) => !!kinds[name]);
    await ctx.as().db.collection("tierKind").replaceOne({ _id: kind }, {
      _id: kind,
      title: input.title,
      ...(input.description ? { description: input.description } : {}),
      base: input.base,
      at: new Date().toISOString(),
    }, { upsert: true });
    return { kind };
  },
});
