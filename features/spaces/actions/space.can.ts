/**
 * `space.can`: whether the caller may do something in a space: `read` it,
 * `write` in it (add to it, use what's in it), or `manage` it (its members,
 * what's shared there). For other features and front ends, which reach spaces
 * only by name: computers check it before someone uses a space's computer.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { may } from "../lib/can.ts";

export default defineAction({
  description: "Whether you may read, write in or manage a space",
  // Written by hand: `verb` is an enum with no `type`, which a type can't say.
  input: {
    type: "object",
    properties: {
      space: { type: "string" },
      verb: { enum: ["read", "write", "manage"] },
    },
    required: ["space", "verb"],
    additionalProperties: false,
  },
  // A question, asked on every preview request: it records nothing.
  record: false,
  allow: people,
  run: async (ctx, input) => {
    return { can: await may(ctx, input.verb, input.space) };
  },
});
