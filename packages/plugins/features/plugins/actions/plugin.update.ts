/**
 * `plugin.update`: an installed plugin, brought to the version the app
 * offers now, by someone who manages its space. What nobody changed since is
 * replaced; what someone changed stays, and `take` names those to have as
 * the plugin says them all the same (`agents/checker`). One that reaches or
 * charges more than what was agreed to is refused (`needs_confirm`), saying
 * what, until `confirm` names its version. All of it is done, or nothing;
 * the whole org's, a space at a time.
 * Routines it brings arrive paused.
 */
import { defineAction, inPerson } from "pairz";
import { mayChange, offered } from "../lib/offered.ts";
import { update } from "../lib/update.ts";

/**
 * @minLength 1
 * @maxLength 200
 */
type PartName = string;

export default defineAction({
  description: "Brings an installed plugin to the version offered now, keeping what people changed",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    plugin: string;
    /** @minLength 1 */
    space: string;
    // Yes to what this version, by its number, reaches or charges past the one installed.
    /** @maxLength 40 */
    confirm?: string;
    // Parts someone changed, to have as the plugin says them: `skills/triage`.
    /** @maxItems 100 */
    take?: PartName[];
  }) => {
    await mayChange(ctx, input.space);
    const record = await update(
      ctx,
      await offered(ctx, input.plugin, input.space),
      input.space,
      input,
    );
    return {
      install: record._id,
      state: record.state,
      version: record.version,
      parts: record.parts,
    };
  },
});
