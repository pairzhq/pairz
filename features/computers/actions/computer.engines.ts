/**
 * `computer.engines`: a person's plans on their computers (see
 * lib/engines.ts), for their settings: which CLIs each of their computers
 * has, signed in or not. A computer that sleeps isn't woken to be asked: it
 * shows what it last said. Only the person themselves, on their own
 * computers.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import {
  type ComputerEngines,
  type EngineName,
  type EngineSeen,
  engineStatus,
  sharedWithOthers,
} from "../lib/engines.ts";

export default defineAction({
  description: "Your computers, and which plans' CLIs each runs, signed in or not",
  allow: inPerson,
  // `{}`, not `Record<string, never>`: its schema has always said `properties: {}`.
  // deno-lint-ignore ban-types
  run: async (ctx, _input: {}): Promise<ComputerEngines[]> => {
    const computers = await ctx.as().db.collection<Computer>("computer")
      .find({ owner: ctx.actor!.id }, { sort: { seen: -1 } });
    return await Promise.all(computers.map(async (computer) => {
      let engines = (computer.engines ?? {}) as Partial<Record<EngineName, EngineSeen>>;
      // An older computer program doesn't know the work: what it last said stays.
      const said = computer.online ? await engineStatus(ctx, computer._id) : undefined;
      if (said) engines = { ...engines, ...said };
      return {
        computer: computer._id,
        ...(computer.name ? { name: computer.name } : {}),
        online: computer.online,
        ...(computer.status ? { status: computer.status } : {}),
        shared: await sharedWithOthers(ctx, computer._id),
        engines,
      };
    }));
  },
});
