/**
 * `plugin.adopt`: an org from before has the app's default plugin from now
 * on, as the org is: its record, with the agents it brings that the org took
 * off its team still off it, and not a space, a chat or an agent changed. For
 * the release that makes the app's own agents a plugin (its `uses`): the app
 * lists it in its `upgrades`, so it runs once in each org from before, and
 * never in a new one, which starts with the plugin by itself.
 *
 * What says an agent is off moves with it, from the org's document of it to
 * the record: one place says so, whatever the agent. One the app still brings
 * by itself too (a default of its) is off where both say it is: its document
 * goes on saying so.
 */
import { type Context, defineAction, invalid } from "pairz";
import { broughtTo, ORG } from "pairz/features/spaces/contract";
import type { Install, PluginDefaults } from "../contract.ts";
import { pluginsOf } from "../lib/offered.ts";
import { byOf, teamFrom } from "../lib/org.ts";
import { digestOf, hashOf, installId } from "../lib/record.ts";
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
    const more = (["skills", "agents", "integrations", "boards", "routines", "prices"] as const)
      .filter((kind) => manifest[kind]?.length);
    if (more.length) {
      throw invalid(
        `plugin.adopt gives an org agents it has already (uses): "${org}" brings ${
          more.join(", ")
        } too, which someone installs.`,
      );
    }
    const system = ctx.as();
    const _id = installId(manifest.name, ORG);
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
    const digest = await digestOf(plugin);
    const at = new Date().toISOString();
    const off = await system.transaction(async (tx) => {
      const installs = tx.db.collection<Install>("pluginInstall");
      if (await installs.findOne({ _id })) return [];
      const documents = agentsIn(system) ? tx.db.collection("agent") : undefined;
      const mine = { _id: { $in: uses }, in: ORG, off: true };
      const off = (await documents?.find(mine) ?? []).map((doc) => String(doc._id));
      await installs.insertOne({
        _id,
        plugin: manifest.name,
        title: manifest.title,
        version: manifest.version,
        digest,
        scope: "org",
        space: ORG,
        by: byOf(ctx),
        state: "installed",
        parts: { uses: Object.fromEntries(uses.map((agent) => [agent, agent])) },
        ...written,
        found: {},
        tried: {},
        team: teamFrom(plugin).map((one) => off.includes(one.agent) ? { ...one, off: true } : one),
        rev: 0,
        at,
        installed: at,
      });
      const still = (await broughtTo(tx.db, ctx)).filter((one) => one.document)
        .map((one) => one.agent);
      await documents?.updateMany(
        { ...mine, _id: { $in: uses.filter((agent) => !still.includes(agent)) } },
        { $unset: { off: "" } },
      );
      return off;
    });
    await before(ctx);
    return { install: _id, off };
  },
});

/** Whether people make agents here (`@pairz/team`), so an org may have taken one of the app's off. */
const agentsIn = (ctx: Context): boolean => !!ctx.describe().collections.agent;
