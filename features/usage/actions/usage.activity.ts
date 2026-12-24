/**
 * `usage.activity` `{ filter?, limit? }`: what was done, newest first, as
 * people recognize it rather than as it's kept, each with what it
 * was charged (and, for staff, what it cost). Filtered as totals are
 * (`category`, `tags.space`…); everyone's for those who see the org's (its
 * owners, admins and finance), else the caller's own (see usage.org.ts). Each item is one of:
 *
 * - `turn`: an agent's turn, the records sharing `tags.turn`: its agent,
 *   conversation, space and person, its main model (the one charged most),
 *   and its model calls (`calls`), oldest first;
 * - `model`: model calls outside a turn, by day: a conversation's upkeep
 *   (its summaries, memory notes, a voice message transcribed: `purposes`),
 *   one a day; else by agent or purpose and person (drafting an agent, or
 *   an agent's calls from before turns were recorded);
 * - `session`: a computer awake, from one wake to its release (its records
 *   share `tags.session`), with how long;
 * - `computer`: a computer's day, for what has no session: its disk or
 *   snapshot's storage, and minutes metered before sessions were recorded;
 * - `app`: an app's day: its builds, what it ran, its requests;
 * - `plugin`: what a plugin's own prices charged in a day (a card finished),
 *   and how many times; its agents' calls are in their turns;
 * - `other`: any other type's, by subject and day.
 *
 * `names`: the conversations, spaces, computers, apps and plugins they name, as the
 * caller reaches them. `more`: there are older ones (ask for more).
 */
import { defineAction, type Filter, people } from "../../../runtime/mod.ts";
import { activity } from "../lib/activity.ts";

export default defineAction({
  description:
    "What was done, newest first (agents' turns, computers' sessions, apps' days), with what " +
    "each was charged: everyone's for the org's owners, admins and finance, your own for others",
  record: false,
  allow: people,
  run: (ctx, input: {
    filter?: Record<string, unknown>;
    /**
     * @integer
     * @minimum 1
     * @maximum 200
     */
    limit?: number;
  }) => activity(ctx, input as { filter?: Filter; limit?: number }),
});
