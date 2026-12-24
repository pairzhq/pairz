/**
 * `plugin.renew`: looks for something newer than each plugin from outside
 * that's approved, a day after the last look, one after another. What's
 * found waits for a yes, as if someone had brought it. Each hour, by its
 * schedule, since an org isn't open all day; and then the servers the
 * registry took down are known at once, where the directory keeps its list,
 * those that still wait for a yes too.
 */
import { defineAction } from "pairz";
import type { Import } from "../contract.ts";
import { renew } from "../lib/outside/bring.ts";
import { settingsOf } from "../lib/outside/get.ts";
import { directoryOf } from "../lib/outside/registry.ts";
import { importsOf } from "../lib/outside/imports.ts";

const DAY = 24 * 3_600_000;

export default defineAction({
  description: "Looks for newer versions of the plugins brought from outside",
  // No `allow`: only the system calls it.
  run: async (ctx, _: Record<string, never>) => {
    if (!settingsOf(ctx)) return { looked: 0 };
    const all = (await importsOf(ctx).find({})).filter((one) => !one.gone);
    const sourceOf = ({ waiting, approved }: Import) => (waiting ?? approved)!.source;
    const nameOf = (one: Import) => {
      const source = sourceOf(one);
      return source.from === "registry" ? source.name : "";
    };
    const names = [...new Set(all.map(nameOf).filter(Boolean))];
    const gone = names.length
      ? await directoryOf(ctx).mcpGone?.(names).catch(() => [] as string[]) ?? []
      : [];
    const now = Date.now();
    const due = all.filter((one) =>
      gone.includes(nameOf(one)) ||
      (one.approved && now - Date.parse(one.checked ?? "1970-01-01") >= DAY)
    );
    // One place that's asked too much isn't asked for the rest: they're due still, the next hour.
    const busy = new Set<string>();
    let looked = 0;
    for (const record of due) {
      const { from } = sourceOf(record);
      if (busy.has(from)) continue;
      try {
        await renew(ctx, record, "system");
        looked++;
      } catch (error) {
        if ((error as { code?: string }).code !== "busy") throw error;
        busy.add(from);
      }
    }
    return { looked };
  },
});
