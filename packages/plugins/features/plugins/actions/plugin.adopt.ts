/**
 * `plugin.adopt`: an org from before has the app's default plugin from now
 * on, as the org is: its record, with the agents it brings that the org took
 * off its team still off it, and not a space, a chat or an agent changed. For
 * the release that makes the app's own agents a plugin (its `uses`): the app
 * lists it in its `upgrades`, so it runs once in each org from before, and
 * never in a new one, which starts with the plugin by itself.
 */
import { defineAction, invalid } from "pairz";
import { ALL, GUESTS } from "pairz/features/spaces/contract";
import type { PluginDefaults } from "../contract.ts";
import { pluginsOf } from "../lib/offered.ts";
import { answersIn, byOf } from "../lib/answers.ts";
import { digestOf, hashOf, installId, installsOf } from "../lib/record.ts";
import { before } from "../lib/start.ts";
import { termsOf } from "../lib/terms.ts";

export default defineAction({
  description: "Gives an org from before the app's default plugin, as the org is",
  // No `allow`: only the system calls it, as an app's upgrade.
  run: async (ctx, _: Record<string, never>) => {
    const { org } = (ctx.resources.pluginDefaults ?? {}) as PluginDefaults;
    const plugin = pluginsOf(ctx, "org").find(({ manifest }) => manifest.name === org);
    if (!plugin) throw invalid("plugin.adopt is for an app's default plugin (pluginDefaults.org).");
    const { manifest } = plugin;
    const more = (["skills", "agents", "integrations", "workflows", "routines", "prices"] as const)
      .filter((kind) => manifest[kind]?.length);
    if (more.length) {
      throw invalid(
        `plugin.adopt gives an org agents it has already (uses): "${org}" brings ${
          more.join(", ")
        } too, which someone installs.`,
      );
    }
    const system = ctx.as();
    const list = [ALL, GUESTS];
    const _id = installId(manifest.name, list);
    const uses = manifest.uses ?? [];
    const hashes = async (of: (agent: string) => unknown) =>
      Object.fromEntries(
        await Promise.all(uses.map(async (agent) => [agent, await hashOf(of(agent))])),
      );
    // As an install would have written it.
    const written = {
      hashes: { uses: await hashes((agent) => ({ agent })) },
      said: { uses: await hashes((agent) => agent) },
      agreed: await termsOf(plugin),
    };
    // Agents every space had by themselves are the plugin's to bring from now on: each works where
    // it did, and where somebody said otherwise, as they said.
    const said = (await system.db.collection("agent").find({ _id: { $in: uses } }))
      .map(({ _id }) => _id);
    for (const id of uses.filter((one) => !said.includes(one))) {
      await system.call("seen.set", { on: "agent", id, in: list });
    }
    const digest = await digestOf(plugin);
    const at = new Date().toISOString();
    const installs = installsOf(system);
    const parts = { uses: Object.fromEntries(uses.map((agent) => [agent, agent])) };
    if (!await installs.findOne({ _id })) {
      await installs.insertOne({
        _id,
        in: list,
        plugin: manifest.name,
        title: manifest.title,
        version: manifest.version,
        digest,
        by: byOf(ctx),
        state: "installed",
        parts,
        ...written,
        found: {},
        at,
        installed: at,
      });
    }
    await answersIn(system, plugin, { in: list, parts }, false);
    await before(ctx);
    return { install: _id };
  },
});
