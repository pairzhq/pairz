/**
 * `mcp.here`: what an Integrations screen shows, in one call: each
 * integration and where it stands for the caller (lib/status.ts), and the
 * connections behind them, with their tools. With a space: the ones that work
 * there (the space's, the org's, the caller's personal ones) and whether the
 * caller manages it (`manage`, who installs there). Without: the caller's own,
 * wherever they work, and the org's; and `admin`, whether they install for the
 * whole org. And `callback`, the redirect URI to register an app's own client
 * with (for a server that registers none itself). Each integration says what
 * the caller lets agents do with it without asking (`allowed`). Never a token
 * or a secret.
 * Unrecorded.
 */
import { defineAction, inPerson, personOf } from "../../../runtime/mod.ts";
import { may, must, namesFor } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { McpReconnectReason, McpStatus, McpTool } from "../contract.ts";
import { letBy } from "../lib/ask.ts";
import { mayChange, servers } from "../lib/catalog.ts";
import { ORG, runsTheOrg, SELF } from "../lib/policy.ts";
import { connectionsFor, integrations } from "../lib/status.ts";
import { appAddress, CALLBACK_PATH, settingsOf } from "../lib/settings.ts";

export type McpHereRow = {
  connection: string;
  name: string;
  url: string;
  status: McpStatus;
  reason?: McpReconnectReason;
  /** A sentence for its person, when it needs reconnecting. */
  problem?: string;
  shared: boolean;
  mine: boolean;
  owner: { id: string; name: string };
  /** Where it works: a space's id, `@` (personal), or `*` (the org's). */
  in: string;
  where: string;
  tools: { as: string; name: string; title?: string; readOnly?: boolean }[];
  toolsOff: string[];
  off: string[];
  /** Its catalog entry, and what of it the caller may see and change: never its secret. */
  server?: string;
  editable: boolean;
  clientId?: string;
  hasSecret?: boolean;
};

export default defineAction({
  description:
    "Lists the integrations a screen shows, where each stands for the caller, and the connections behind them",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 100 */
    space?: string;
  }) => {
    const me = personOf(ctx.actor)!;
    const { space } = input;
    if (space) await must(ctx, "read", space, "You can't see that space.");
    const found: Connection[] = await connectionsFor(ctx, space);
    const spaceIds = [...new Set(found.map((d) => d.in).filter((i) => i !== SELF && i !== ORG))];
    const spaceNames = new Map(
      spaceIds.length
        ? (await ctx.as().db.collection<{ _id: string; name?: string }>("space")
          .find({ _id: { $in: spaceIds } })).map((s) => [s._id, s.name ?? "A space"])
        : [],
    );
    const owners = [...new Set(found.map((d) => d.person))];
    const names = await namesFor(ctx, owners).catch(() => ({} as Record<string, string>));
    const ids = [...new Set(found.flatMap((d) => d.server ? [d.server] : []))];
    const entries = new Map(
      ids.length
        ? (await servers(ctx).find({ _id: { $in: ids } })).map((e) => [e._id, e] as const)
        : [],
    );
    const editable = new Map<string, boolean>();
    for (const [id, entry] of entries) editable.set(id, await mayChange(ctx, entry));
    const rows: McpHereRow[] = found.map((doc) => ({
      connection: doc._id,
      name: doc.name,
      url: doc.url,
      status: doc.status,
      ...(doc.reason ? { reason: doc.reason } : {}),
      ...(doc.problem ? { problem: doc.problem } : {}),
      shared: !!doc.shared,
      mine: doc.person === me,
      owner: { id: doc.person, name: names[doc.person] ?? doc.person },
      in: doc.in,
      where: doc.in === SELF
        ? "Personal"
        : doc.in === ORG
        ? "Your organization"
        : spaceNames.get(doc.in) ?? "A space",
      tools: ((doc.tools ?? []) as McpTool[]).map((t) => ({
        as: t.as,
        name: t.name,
        ...(t.description
          ? { title: t.description.replace(/^From "[^"]*", an outside MCP server: /, "") }
          : {}),
        ...(t.annotations?.readOnly !== undefined ? { readOnly: t.annotations.readOnly } : {}),
      })),
      toolsOff: doc.toolsOff ?? [],
      off: doc.off ?? [],
      ...(() => {
        const entry = doc.server ? entries.get(doc.server) : undefined;
        if (!entry) return { editable: false };
        const mayEdit = !!editable.get(entry._id);
        return {
          server: entry._id,
          editable: mayEdit,
          ...(mayEdit && entry.clientId ? { clientId: entry.clientId } : {}),
          ...(mayEdit && entry.secret ? { hasSecret: true } : {}),
        };
      })(),
    }));
    rows.sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name));
    const catalog = (await ctx.call<{ space: string }[]>("mcp.servers", {}))
      .filter((entry) => !space || entry.space === space || entry.space === ORG);
    const callback = appAddress(settingsOf(ctx), CALLBACK_PATH);
    const lets = await letBy(ctx);
    return {
      integrations: (await integrations(ctx, space, found)).map((row) => {
        const allowed = lets.get(row.server ?? row.connection!);
        return allowed ? { ...row, allowed } : row;
      }),
      connections: rows,
      manage: space ? await may(ctx, "manage", space) : false,
      admin: await runsTheOrg(ctx),
      catalog,
      ...(callback ? { callback } : {}),
    };
  },
});
