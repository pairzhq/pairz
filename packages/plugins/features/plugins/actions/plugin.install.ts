/**
 * `plugin.install`: a plugin the app offers, into a space, by someone who
 * manages it: its skills, agents, integrations, boards and routines, made as
 * they'd make each by hand. What's wrong with it is said all together,
 * before anything is made. Run again, one that stopped goes on from there,
 * and one that's installed stays as it is. Its routines arrive paused,
 * unless it says `running`.
 */
import { defineAction, inPerson } from "pairz";
import { mayInstall, offered } from "../lib/offered.ts";
import { install, startOf } from "../lib/install.ts";

export default defineAction({
  description:
    "Installs a plugin in a space: its skills, agents, integrations, boards and routines",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    plugin: string;
    /** @minLength 1 */
    space: string;
    // Its routines run from now on; paused, unless said.
    running?: boolean;
  }) => {
    await mayInstall(ctx, input.space);
    const plugin = offered(ctx, input.plugin);
    const record = await install(ctx, plugin, input.space, { running: input.running });
    const start = await startOf(ctx, plugin, record);
    const { answers = "" } = plugin.manifest;
    const agent = record.parts.agents?.[answers] ?? record.parts.uses?.[answers];
    return {
      install: record._id,
      state: record.state,
      version: record.version,
      parts: record.parts,
      ...(start ? { start } : {}),
      ...(agent ? { answers: agent } : {}),
    };
  },
});
