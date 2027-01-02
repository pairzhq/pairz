/**
 * `plugin.install`: a plugin the app offers, for a space, several or all of
 * them (`*`), by someone who manages each (for all, who runs the org): its
 * skills, agents, integrations, workflows and routines, made as they'd make
 * each by hand, once for all of its spaces. What's wrong with it is said all
 * together, before anything is made, and all of it is there or nothing. Run
 * again, one that's installed stays as it is, and a space has each plugin
 * once. Its routines arrive paused, unless it says `running`. With
 * `answers`, the agent it says to talk to first is the default responder of
 * its spaces from now on.
 */
import { defineAction, inPerson } from "pairz";
import { listFrom, mayChange, offered } from "../lib/offered.ts";
import { install, startOf } from "../lib/install.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description:
    "Installs a plugin for a space, several or all: its skills, agents, integrations, workflows and routines",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    plugin: string;
    // A space's id, several, or `*`: all of them, and those to come.
    space: Space | Space[];
    // Its routines run from now on; paused, unless said.
    running?: boolean;
    // The agent to talk to first is the space's default responder.
    answers?: boolean;
  }) => {
    const list = listFrom(input.space);
    await mayChange(ctx, list);
    const plugin = await offered(ctx, input.plugin, list);
    const { running, answers: answering } = input;
    const record = await install(ctx, plugin, list, { running, answers: answering });
    const start = await startOf(ctx, plugin, record);
    const { answers = "" } = plugin.manifest;
    const agent = record.parts.agents?.[answers] ?? record.parts.uses?.[answers];
    return {
      install: record._id,
      in: record.in,
      state: record.state,
      version: record.version,
      parts: record.parts,
      ...(start ? { start } : {}),
      ...(agent ? { answers: agent } : {}),
    };
  },
});
