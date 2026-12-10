/**
 * `shell.set`: changes where a person is; `null` removes a field.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Open } from "../collections/shell.ts";

export default defineAction({
  description: "Changes a person's shell state: what's open, what was listed",
  record: false,
  run: async (ctx, { person, ...fields }: {
    person: string;
    open?: Open | null;
    listed?: string[] | null;
    space?: string | null;
  }) => {
    const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));
    const unset = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v === null).map(([k]) => [k, true]),
    );
    if (!Object.keys(set).length && !Object.keys(unset).length) return;
    await ctx.db.collection("shell").updateOne(
      { _id: person },
      {
        ...(Object.keys(set).length ? { $set: set } : {}),
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
      { upsert: true },
    );
  },
  // After `run`, which types the input it reads. Your own shell, and nobody else's.
  allow: (actor, input) => actor.kind === "person" && actor.id === input.person,
});
