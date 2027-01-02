/**
 * `plugin.seen`: who has a plugin from now on (`in`), once `seen.set` checked
 * who may: what it brought goes with it, but what somebody gave a list of its
 * own. A space has each plugin once, and it's for the spaces its maker says.
 */
import { defineAction } from "pairz";
import type { Install } from "../contract.ts";
import { mustSuit, onceEach } from "../lib/install.ts";
import { offeredTo } from "../lib/offered.ts";
import { installsOf, save } from "../lib/record.ts";
import { show } from "../lib/seen.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description: "Changes which spaces have a plugin, and what it brought with it",
  transaction: true,
  // No `allow`: `seen.set` calls it, which checks who may.
  run: async (ctx, { id, in: list }: { id: string; in: Space[] }) => {
    // The record is the system's to write here; what goes with it changes as by whoever asked.
    const system = ctx.as();
    const record = await installsOf(system).findOne({ _id: id }) as Install;
    const plugin = await offeredTo(system, record.plugin, record.in);
    if (plugin) mustSuit(plugin, list);
    await onceEach(ctx, record, list, id);
    await show(ctx, record, list);
    await save(system, record);
  },
});
