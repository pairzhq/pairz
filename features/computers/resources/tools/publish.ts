/**
 * `publish`: what one of the agent's jobs serves (or a preview of the
 * space), under a name of its own, open to anyone and kept running; its
 * person says yes first, every time (see lib/publish.ts).
 */
import { tool } from "../../../chat/contract.ts";
import type { Preview } from "../../collections/preview.ts";
import { publishedUrls } from "../../lib/hosts.ts";
import { type Computer, fromOf, mayOpen, previewDesk } from "../../lib/on.ts";
import { makePreview } from "../../lib/preview.ts";
import { nameTaken, previewToChange, publish } from "../../lib/publish.ts";
import { settingsOf } from "../../lib/settings.ts";
import { desksIn, NO_ONE_SPACE } from "../../lib/where.ts";
import { spaceAt } from "../../../spaces/contract.ts";

export default tool({
  outside: false,
  description: "Publishes what one of your background jobs serves under a name, for anyone to " +
    "open, at https://<name>.<domain>/ on each of the app's domains, kept running (started " +
    "again if it stops). Give the name (3 to 40 lowercase letters, digits and hyphens) and the " +
    "job (its id or name; start it with start_job first), a preview of this space (its " +
    "address), or the port. Your person says yes first. Publishing a preview again under " +
    "another name moves it.",
  run: async (input: {
    /**
     * @minLength 3
     * @maxLength 40
     */
    name: string;
    job?: string;
    /**
     * @integer
     * @minimum 1
     * @maximum 65535
     */
    port?: number;
    /** A preview of this space: its address or label. */
    preview?: string;
    computer?: Computer;
  }, ctx) => {
    const space = ctx.in;
    if (!space) return "This conversation isn't in a space, so there's no computer here.";
    if (!spaceAt(space)) return NO_ONE_SPACE;
    const domains = settingsOf(ctx).publish?.domains;
    if (!domains) return "This app doesn't publish what computers serve.";
    if (!input.job && !input.port && !input.preview) {
      return "What does it publish? Give its job, a preview of this space, or the port.";
    }
    const name = input.name.toLowerCase();
    // The preview given (one of this space's), else one made now for the job or port.
    const label = input.preview ? /[a-z0-9]{10}-preview/.exec(input.preview)?.[0] : undefined;
    const given = label
      ? await ctx.db.collection<Preview>("preview").findOne({ _id: label, space })
      : undefined;
    if (input.preview && !given) return `There's no preview ${input.preview} in this space.`;
    const taken = await nameTaken(ctx, name, given?._id);
    if (taken) return taken;
    const desk = given
      ? (await desksIn(ctx, space)).find((d) => d.computer === given.computer) ??
        "That preview's computer isn't in this space any more."
      : await previewDesk(ctx, space, input);
    if (typeof desk === "string") return desk;
    const address = publishedUrls(name, domains)[0];
    const from = fromOf(given ?? input);
    const may = await mayOpen(ctx, desk, `publish ${name} at ${address}${from}`, address);
    if (may !== true) return may;
    const made = given?._id ?? (await makePreview(ctx, {
      in: space,
      desk: desk._id,
      ...(input.job ? { job: input.job } : {}),
      ...(input.port ? { port: input.port } : {}),
    })).label;
    const published = await publish(ctx, await previewToChange(ctx, made), name);
    return `Published as ${name}, open to anyone: ${published.urls.join(" and ")}` +
      (published.note ? `\n${published.note}` : "");
  },
});
