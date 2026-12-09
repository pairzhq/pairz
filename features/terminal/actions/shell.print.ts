/** `shell.print`: what a command printed, for the screen to print once. */
import { defineAction, type Json } from "../../../runtime/mod.ts";

/** Printed things kept per person: the screen has long printed older ones. */
const KEPT = 50;
let last = 0;
const now = () => new Date(last = Math.max(Date.now(), last + 1)).toISOString();

export default defineAction({
  description: "Prints text, or an item through its kind's View, on a person's screen",
  record: false,
  run: async (ctx, input: {
    person: string;
    text?: string;
    kind?: string;
    item?: Json;
    hints?: Record<string, unknown>;
  }) => {
    const output = ctx.db.collection("output");
    await output.insertOne({ ...input, at: now() });
    const old = await output.find({ person: input.person }, { sort: { at: -1 }, skip: KEPT });
    if (old.length) await output.deleteMany({ _id: { $in: old.map((o) => o._id) } });
  },
  // After `run`, whose input type it reads: your own screen, and nobody else's.
  allow: (actor, input) => actor.kind === "person" && actor.id === input.person,
});
