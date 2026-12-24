/**
 * `mcp.look`: what a server offers, read by who decides what's let of it,
 * and nothing kept. One by its address (`url`), before it's installed: asked
 * with no sign-in and no key, as anyone could, so `signIn` when it tells only
 * who signs in. One installed (`server`): what it listed last to whoever is
 * connected to it, with the tools its entry doesn't let (`on: false`). By the
 * org's owners and admins, whoever may change that one, or, where the org has
 * nobody to approve servers, anyone. Unrecorded.
 */
import { defineAction, failure, forbidden, inPerson } from "../../../runtime/mod.ts";
import { changeable, offers, servers, visible } from "../lib/catalog.ts";
import { guarded, reachable } from "../lib/http.ts";
import { policyOf, runsTheOrg } from "../lib/policy.ts";
import { open, type Unauthorized } from "../lib/rpc.ts";
import { connections, listed } from "../lib/session.ts";
import { settingsOf } from "../lib/settings.ts";
import type { McpLook, McpTool } from "../contract.ts";

export default defineAction({
  description: "Shows the tools an MCP server offers, for who decides which of them agents may use",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    // One that isn't installed, by its address.
    /** @maxLength 2000 */
    url?: string;
    // Or one that is, by its id.
    /** @maxLength 64 */
    server?: string;
  }): Promise<McpLook> => {
    if (input.server) {
      const entry = await runsTheOrg(ctx)
        ? await servers(ctx).findOne({ _id: input.server })
        : await changeable(ctx, input.server);
      if (!entry || !await visible(ctx, entry)) {
        throw failure("not_found", "No such server here", { public: true });
      }
      const all = new Map<string, McpTool>((entry.listed ?? []).map((tool) => [tool.name, tool]));
      for (const { tools = [] } of await connections(ctx).find({ server: entry._id })) {
        for (const tool of tools) all.set(tool.name, tool);
      }
      return { tools: [...all.values()].map((tool) => shown(tool, offers(entry, {}, tool.name))) };
    }
    if (!await runsTheOrg(ctx) && await policyOf(ctx) !== "allowed") {
      throw forbidden("Only the org's owners and admins look at a server before it's installed.");
    }
    if (!input.url || !URL.canParse(input.url)) {
      throw failure("invalid", "Give a server's address", { public: true });
    }
    const settings = settingsOf(ctx);
    const url = new URL(input.url);
    await reachable(url, settings);
    try {
      const session = await open({
        url: url.toString(),
        fetch: guarded(ctx, settings),
        maxBytes: settings.maxBytes,
      });
      const { tools } = await listed(ctx, "look", session).finally(() => session.close());
      return { tools: tools.map((tool) => shown(tool)) };
    } catch (error) {
      const { code } = error as Unauthorized;
      if (code !== "mcp_unauthorized" && code !== "mcp_scope") throw error;
      return { tools: [], signIn: true };
    }
  },
});

const shown = ({ name, description, annotations }: McpTool, on?: boolean) => ({
  name,
  description,
  ...(annotations?.readOnly ? { readOnly: true as const } : {}),
  ...(on === undefined ? {} : { on }),
});
