/**
 * `plugin.tools`: the tools a server of a plugin from outside offers, for
 * whoever decides which its agents may use: one that's installed, as it
 * listed them to whoever connected it, with those nobody approved yet; else
 * asked now at its address, with no key, which tells them only if it tells
 * anyone (`signIn`). Unrecorded.
 */
import { defineAction, inPerson } from "pairz";
import type { McpLook } from "pairz/features/mcpClient/contract";
import type { Install } from "../contract.ts";
import { deciding } from "../lib/outside/approve.ts";
import { refused } from "../lib/outside/get.ts";
import { hiddenIn, inSight, plainWords } from "../lib/outside/hidden.ts";
import { filesIn } from "../lib/outside/imports.ts";
import { outsidePlugin } from "../lib/outside/source.ts";
import { installsOf } from "../lib/record.ts";

export default defineAction({
  description: "Shows the tools a server of a plugin from outside offers, to name those let",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    import: string;
    // One of its integrations, by its name.
    /** @minLength 1 */
    integration: string;
  }): Promise<McpLook> => {
    const record = await deciding(ctx, input.import);
    const copy = (record.waiting ?? record.approved)!;
    const serverIn = async (digest?: string) => {
      const files = digest && await filesIn(ctx, record._id, digest);
      return files
        ? outsidePlugin(files).manifest.integrations?.find((one) => one.name === input.integration)
        : undefined;
    };
    const its = await serverIn(copy.digest);
    if (!its) throw refused("not_found", `It has no integration "${input.integration}".`);
    // The one installed is asked only while it's at the address that's being decided on.
    const now = record.waiting ? await serverIn(record.approved?.digest) : its;
    const install = now?.url === its.url &&
      await installsOf(ctx.as()).findOne({ _id: record._id }) as Install | null;
    const server = (install || undefined)?.parts.integrations?.[its.name];
    const listed = server === undefined
      ? undefined
      : await ctx.call<McpLook>("mcp.look", { server }).catch(() => undefined);
    const { tools, ...rest } = listed?.tools.length
      ? listed
      : await ctx.call<McpLook>("mcp.look", { url: its.url });
    return {
      // A tool whose name hides something couldn't be read by who names it.
      tools: tools.filter(({ name }) => !Object.keys(hiddenIn(name)).length).map((tool) => ({
        ...tool,
        description: plainWords(inSight(tool.description), 1_500),
      })),
      ...rest,
    };
  },
});
