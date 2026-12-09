/**
 * `computer.publish` `{ label, name }`: a preview answers at
 * `https://<name>.<domain>/` on every publish domain too, open to anyone,
 * its job kept running (see lib/publish.ts). Published again under another
 * name, it moves. It answers its addresses (`urls`), and what it couldn't do
 * (`note`: keep its job running).
 *
 * For whoever made the preview, or those who manage its space; never
 * platform staff on a computer that isn't theirs. An agent publishes with
 * its `publish` tool, which asks its person (or that computer's owner) first.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { fail } from "../lib/claims.ts";
import { notAnAgent, notStaffOn, previewToChange, publish } from "../lib/publish.ts";
import { settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "Publishes a preview under a name, open to anyone, its job kept running",
  allow: people,
  run: async (ctx, input: {
    label: string;
    /** @maxLength 63 */
    name: string;
  }) => {
    notAnAgent(ctx);
    if (!settingsOf(ctx).publish) {
      throw fail("This app doesn't publish (the computers resource's publish).");
    }
    const found = await previewToChange(ctx, input.label);
    await notStaffOn(ctx, found.computer);
    return await publish(ctx, found, input.name.toLowerCase());
  },
});
