/**
 * `plugin.remove`: a plugin taken out of a space, by someone who manages it:
 * its prices first, then its routines, agents, skills and integrations.
 * What was there before it stays, and what people did with it (workflows,
 * cards, documents, chats). An agent or a skill someone changed stays too,
 * as the space's own, unless `discard` names it (`agents/checker`). All of it
 * is done, or nothing; the whole org's, a space at a time.
 */
import { defineAction, inPerson } from "pairz";
import { mayChange } from "../lib/offered.ts";
import { remove } from "../lib/remove.ts";

/**
 * @minLength 1
 * @maxLength 200
 */
type PartName = string;

export default defineAction({
  description:
    "Takes a plugin out of a space: what it added goes; workflows, cards, documents and chats stay",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    plugin: string;
    /** @minLength 1 */
    space: string;
    // Agents and skills someone changed that go all the same: `agents/checker`.
    /** @maxItems 100 */
    discard?: PartName[];
  }) => {
    await mayChange(ctx, input.space);
    const { record, kept } = await remove(ctx, input);
    return { install: record._id, state: record.state, kept };
  },
});
