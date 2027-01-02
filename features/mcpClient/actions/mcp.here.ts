/**
 * `mcp.here`: what an Integrations screen shows, in one call: each
 * integration and where it stands for the caller (lib/status.ts), and the
 * connections behind them, with their tools. At a place (`space`): those used
 * there, and the caller's own, in their Personal space, which work wherever
 * they are; in the org (`*`, or nowhere said), all they see but what's kept
 * in Personal spaces. Whether the caller installs there (`manage`), and runs
 * the org (`admin`). And `callback`, the redirect URI to register an app's own
 * client with (for a server that registers none itself). Each integration says
 * what the caller lets agents do with it without asking (`allowed`). Never a
 * token or a secret.
 * Unrecorded.
 */
import { defineAction, inPerson, personOf } from "../../../runtime/mod.ts";
import { mustSee, namesFor, ORG, type Seen, verbsAt } from "../../spaces/contract.ts";
import type { McpReconnectReason, McpStatus, McpTool } from "../contract.ts";
import { letBy } from "../lib/ask.ts";
import { mayChange } from "../lib/catalog.ts";
import { runsTheOrg } from "../lib/policy.ts";
import { foundAt, integrations } from "../lib/status.ts";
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
  /** Who sees it: its integration's list. */
  in: Seen;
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
    const { space = ORG } = input;
    if (space !== ORG) await mustSee(ctx, "read", space, "You can't see that space.");
    const at = await foundAt(ctx, space);
    const { connections: found } = at;
    const owners = [...new Set(found.map((d) => d.person))];
    const names = await namesFor(ctx, owners).catch(() => ({} as Record<string, string>));
    const entries = new Map(at.entries.map((entry) => [entry._id, entry] as const));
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
      in: entries.get(doc.server ?? "")?.in ?? doc.in,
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
    const callback = appAddress(settingsOf(ctx), CALLBACK_PATH);
    const lets = await letBy(ctx);
    return {
      integrations: (await integrations(ctx, at)).map((row) => {
        const allowed = lets.get(row.server ?? row.connection!);
        return allowed ? { ...row, allowed } : row;
      }),
      connections: rows,
      manage: (await verbsAt(ctx, space)).has("manage"),
      admin: await runsTheOrg(ctx),
      ...(callback ? { callback } : {}),
    };
  },
});
