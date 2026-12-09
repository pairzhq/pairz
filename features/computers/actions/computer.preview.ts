/**
 * `computer.preview` `{ in?, desk?, computer?, job?, port?, visibility? }`:
 * an address for what a job on a space's computer serves (see
 * lib/preview.ts). Made by a person or, through the `preview` tool, by an
 * agent for one: an agent only for the space's members (its `preview` tool
 * asks its person before opening one to anyone).
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { makePreview } from "../lib/preview.ts";
import { notAnAgent } from "../lib/publish.ts";

export default defineAction({
  description: "Makes an address for what a job on a space's computer serves",
  // Written by hand: `visibility` is an enum without a `type`, which a type would add.
  input: {
    type: "object",
    properties: {
      in: { type: "string" },
      /** The space's computer to preview from (its desk there); else one online first. */
      desk: { type: "string" },
      /** Or that computer by its name (an agent's choice), or its id. */
      computer: { type: "string" },
      /** A job's id (or name), as the computer lists them: its port, unless `port` says. */
      job: { type: "string" },
      port: { type: "integer", minimum: 1, maximum: 65535 },
      visibility: { enum: ["members", "link"] },
    },
    additionalProperties: false,
  },
  allow: people,
  run: (ctx, input) => {
    if (input.visibility === "link") notAnAgent(ctx);
    return makePreview(ctx, input);
  },
});
