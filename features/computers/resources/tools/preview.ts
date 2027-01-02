/**
 * `preview`: an address for what one of the agent's jobs serves (a dev
 * server, a site), for the space's members to open, or anyone with the
 * link (asked first; see lib/preview.ts).
 */
import { tool } from "../../../chat/contract.ts";
import { type Computer, fromOf, mayOpen, previewDesk } from "../../lib/on.ts";
import { makePreview } from "../../lib/preview.ts";
import { NO_ONE_SPACE } from "../../lib/where.ts";
import { spaceAt } from "../../../spaces/contract.ts";

export default tool({
  outside: false,
  description: "Makes a link to what one of your background jobs serves (a dev server, a site), " +
    "for the people of this space to open in their browser: give the job (its id or name; " +
    "it's found on whichever computer runs it) or the port it serves (and the computer, when " +
    "not the default). Start the server with start_job first. visibility link: anyone with " +
    "the link opens it, not only the space's members; your person says yes first.",
  run: async (input: {
    job?: string;
    /**
     * @integer
     * @minimum 1
     * @maximum 65535
     */
    port?: number;
    visibility?: "members" | "link";
    computer?: Computer;
  }, ctx) => {
    if (!ctx.in) return "This conversation isn't in a space, so there's no computer here.";
    if (!spaceAt(ctx.in)) return NO_ONE_SPACE;
    const given = {
      in: ctx.in,
      ...(input.job ? { job: input.job } : {}),
      ...(input.port ? { port: input.port } : {}),
      ...(input.computer ? { computer: input.computer } : {}),
    };
    if (input.visibility !== "link") {
      const { url } = await ctx.call<{ url: string }>("computer.preview", given);
      return `${url}\nOnly this space's members can open it, signed in to the app.`;
    }
    const desk = await previewDesk(ctx, ctx.in, input);
    if (typeof desk === "string") return desk;
    const may = await mayOpen(ctx, desk, `publish a link anyone can open${fromOf(input)}`);
    if (may !== true) return may;
    const { url } = await makePreview(ctx, { ...given, visibility: "link" });
    return `${url}\nAnyone with the link can open it.`;
  },
});
