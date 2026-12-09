/**
 * `tiers.choose` `{ tier, space?, thread?, mine? }`: the tier for the org (its
 * owners and admins), a space (its managers), a conversation (anyone in it)
 * or the person's own default for new chats (`mine`); null: the one above.
 * Those who don't run the org can't choose a tier over its `cap`; where the
 * org uses only its default (`fixed`), nobody chooses below it. In person; a
 * change applies from each conversation's next reply.
 */
import { defineAction, failure, inPerson, invalid } from "pairz";
import { must } from "pairz/features/access/contract";
import { choices, running, runsOrg, setTier } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";
import { aboveCap, ORG_CHOICE, personChoice, spaceChoice, threadChoice } from "../lib/tiers.ts";

export default defineAction({
  description: "Chooses the tier for the org, a space, a conversation or your new chats",
  allow: inPerson,
  run: async (ctx, input: {
    tier: string | null;
    space?: string;
    thread?: string;
    mine?: boolean;
  }) => {
    const { tiers } = await orgTiersOf(ctx.as());
    if (input.tier !== null && !tiers[input.tier]) {
      throw invalid(`There's no tier "${input.tier}".`);
    }
    const where = [input.space, input.thread, input.mine].filter(Boolean).length;
    if (where > 1) throw invalid("Choose for one place at a time.");
    if (input.tier) {
      const org = await choices(ctx).findOne({ _id: ORG_CHOICE });
      const cap = org?.cap;
      // Only the default: nobody chooses another below the org.
      if (org?.fixed && where) {
        throw failure(
          "forbidden",
          "Every chat uses your org's default tier: its owners and admins chose so.",
          { public: true },
        );
      }
      // Over the cap: only who runs the org.
      if (aboveCap(tiers, input.tier, cap) && !await running(ctx)) {
        throw failure(
          "forbidden",
          `Your org's owners and admins let members use tiers up to ${tiers[cap!].title}.`,
          { public: true },
        );
      }
    }
    if (input.thread) {
      if (!await ctx.db.collection("thread").findOne({ _id: input.thread })) {
        throw failure("forbidden", "You can't change that conversation.", { public: true });
      }
      await setTier(ctx, threadChoice(input.thread), input.tier, { thread: input.thread });
    } else if (input.mine) {
      const person = ctx.actor!.id;
      await setTier(ctx, personChoice(person), input.tier, { person });
    } else if (input.space) {
      await must(ctx, "manage", input.space, "Only this space's managers choose its tier.");
      await setTier(ctx, spaceChoice(input.space), input.tier, { space: input.space });
    } else {
      await runsOrg(ctx, "choose its default tier");
      await setTier(ctx, ORG_CHOICE, input.tier, {});
    }
    return { tier: input.tier };
  },
});
