/**
 * Which tier applies where (`modelChoice`): the org's (`_id: "org"`, with
 * what its members may use: `cap`, the highest tier they may choose, or
 * `fixed`, only its default; and `plansFirst`, their subscriptions used
 * whenever possible), a space's (`space:<id>`), a conversation's
 * (`thread:<id>`) and a person's own default for new chats (`person:<id>`).
 * Each a tier by its name, never a copy: changing a tier moves everyone on
 * it. Changed only through `tiers.choose`, `tiers.cap` and
 * `tiers.plansFirst`, which say who
 * may; read by `_id`, so a turn's asking costs what the owner has cached. A
 * person's choice saved when people ordered their plans may still hold
 * `harnesses`: nothing reads it, and their next choice drops it.
 *
 * Queries, for front ends, as the person looking:
 * - `offered` `{ space?, thread? }`: the org's tiers with each kind of
 *   work's chain and a typical message's price at this org's prices, the
 *   kinds and the app's agents of each, what each level chose, and what
 *   applies there. Anyone in the org reads it; a space's and a
 *   conversation's, those who reach them.
 * - `agent` `{ agent, space?, thread? }`: one agent there: its kind, the tier
 *   in force and its chain in it.
 * - `harnesses` `{}`: the app's plans that pay for the person looking (those
 *   a tier's model runs on, and those they've connected), in the plans'
 *   order, each with whether they have it and the first model, in tier
 *   order, it runs (what a test of it tries).
 */
import { defineCollection, forbidden, people, type ReadContext } from "pairz";
import { spaceAt } from "pairz/features/spaces/contract";
import { harnessesShown } from "../lib/plans.ts";
import { agentAt, shownAt } from "../lib/shown.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ModelChoiceFields {
  // The space or conversation it's for, or the person whose default it is; none: the org's.
  space?: string;
  thread?: string;
  person?: string;
  // A tier by its name; none: the one above.
  tier?: string;
  // The org's: the highest tier its members may choose; none: any.
  cap?: string;
  // The org's: its members use only its default; no space, conversation or person chooses.
  fixed?: boolean;
  // The org's: every model of a chain on a member's plans before any on credits, then the
  // tier's fallbacks on their plans; none: model by model, in the tier's order.
  plansFirst?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type ModelChoice = ModelChoiceFields & { _id: string };

/**
 * Where the asker is: a space and a conversation they reach, as the rules say, or it's refused.
 * What all spaces see is in no space: there, the org's tier applies.
 */
async function askedAt(
  ctx: ReadContext,
  given: { space?: string; thread?: string },
): Promise<{ space?: string; thread?: string }> {
  const space = spaceAt(given.space), { thread } = given;
  if (space && !await ctx.db.collection("space").findOne({ _id: space })) {
    throw forbidden("You can't read that space.");
  }
  if (thread && !await ctx.db.collection("thread").findOne({ _id: thread })) {
    throw forbidden("You can't read that conversation.");
  }
  return { ...(space ? { space } : {}), ...(thread ? { thread } : {}) };
}

export default defineCollection<ModelChoiceFields>({
  queries: {
    offered: {
      description: "The org's tiers, what each level chose, and what applies where the asker is",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (_, given, ctx) =>
        await shownAt(ctx, await askedAt(ctx, given as { space?: string; thread?: string })),
    },
    agent: {
      description: "One agent where the asker is: its kind, the tier in force and its chain",
      allow: people,
      run: async (_, given, ctx) => {
        const params = given as { agent: string; space?: string; thread?: string };
        return await agentAt(ctx, params.agent, await askedAt(ctx, params));
      },
    },
    harnesses: {
      description: "The app's plans that pay for the asker, each with whether they have it",
      allow: people,
      run: (_, __, ctx) => harnessesShown(ctx),
    },
  },
});
