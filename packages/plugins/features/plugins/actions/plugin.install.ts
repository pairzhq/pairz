/**
 * `plugin.install`: a plugin the app offers, into a space, by someone who
 * manages it: its skills, agents, integrations, boards and routines, made as
 * they'd make each by hand. What's wrong with it is said all together,
 * before anything is made. Run again, one that stopped goes on from there,
 * and one that's installed stays as it is. Its routines arrive paused,
 * unless it says `running`. With `answers`, the agent it says to talk to
 * first answers the space's new chats from now on.
 *
 * In `*`, it's installed for the whole org, by its owners and admins: its
 * skills and integrations kept once, its agents, and the app's it uses, in
 * every space and each new one. Then, in a space, those who manage it turn it
 * on with this same Action: its boards, routines and prices are made there.
 */
import { defineAction, inPerson } from "pairz";
import { mayChange, offered } from "../lib/offered.ts";
import { install, startOf } from "../lib/install.ts";
import { partsThere } from "../lib/settle.ts";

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
    // The agent to talk to first answers the space's new chats.
    answers?: boolean;
  }) => {
    await mayChange(ctx, input.space);
    const plugin = await offered(ctx, input.plugin, input.space);
    const { running, answers: answering } = input;
    const record = await install(ctx, plugin, input.space, { running, answers: answering });
    const start = await startOf(ctx, plugin, record);
    const { answers = "" } = plugin.manifest;
    const { agents, uses } = await partsThere(ctx, record);
    const agent = agents?.[answers] ?? uses?.[answers];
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
