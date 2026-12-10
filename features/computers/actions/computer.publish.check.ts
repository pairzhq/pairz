/**
 * `computer.publish.check` `{ name, label? }`: whether a name is free to
 * publish under (for that preview), why not, and where it would be:
 * `{ free, why?, urls }`.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { publishedUrls } from "../lib/hosts.ts";
import { nameTaken } from "../lib/publish.ts";
import { settingsOf } from "../lib/settings.ts";

export default defineAction({
  description: "Whether a name is free to publish under, and where it would be",
  allow: people,
  run: async (ctx, input: {
    /** @maxLength 63 */
    name: string;
    label?: string;
  }) => {
    const wanted = input.name.toLowerCase();
    const why = await nameTaken(ctx, wanted, input.label);
    const urls = publishedUrls(wanted, settingsOf(ctx).publish?.domains ?? []);
    return why ? { free: false, why, urls } : { free: true, urls };
  },
});
