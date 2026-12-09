/**
 * `computer.preview.visibility` `{ label, visibility }`: who may open a
 * preview, changed in place (its address stays). For whoever made it, or
 * the space's managers; never platform staff on a computer that isn't
 * theirs, and only a person opens one to anyone with the link.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { notAnAgent, notStaffOn, previewToChange, setVisibility } from "../lib/publish.ts";

export default defineAction({
  description: "Changes who may open a preview, in place: its address stays",
  // Written by hand: `visibility` is an enum without a `type`, which a type would add.
  input: {
    type: "object",
    properties: { label: { type: "string" }, visibility: { enum: ["members", "link"] } },
    required: ["label", "visibility"],
    additionalProperties: false,
  },
  allow: people,
  run: async (ctx, input) => {
    if (input.visibility === "link") notAnAgent(ctx);
    const found = await previewToChange(ctx, input.label);
    await notStaffOn(ctx, found.computer);
    await setVisibility(ctx, found, input.visibility);
    return { label: found._id, visibility: input.visibility };
  },
});
