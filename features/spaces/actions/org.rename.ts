/**
 * `org.rename`: the org's new name, from its owners, in an app serving many
 * orgs (the directory keeps it).
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { directoryOf, standing } from "../lib/org.ts";

export default defineAction({
  description: "Renames the org: its owners'",
  allow: inPerson,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 80
     */
    name: string;
  }) => {
    const mine = await standing(ctx);
    if (mine !== "owner" && mine !== "staff") throw forbidden("Only the org's owners rename it.");
    await directoryOf(ctx).rename(input.name.trim());
    return { name: input.name.trim() };
  },
});
