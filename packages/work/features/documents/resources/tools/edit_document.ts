/** `edit_document`, for agents: text that occurs exactly once in a document, replaced. */
import { tool } from "pairz/features/chat/contract";
import { change, ELSEWHERE, type In, inSpace, link } from "../../lib/tools.ts";

export default tool({
  code: true,
  offer: inSpace,
  description: "Change part of a document of this space (by its title or id): replace text " +
    "that occurs exactly once in it (old, copied exactly, with enough around it to be " +
    "unique) with new text. Read it first." + ELSEWHERE,
  run: ({ document, old, new: next, in: there }: {
    /**
     * Its title or id.
     * @minLength 1
     */
    document: string;
    /**
     * The text to replace, exactly.
     * @minLength 1
     */
    old: string;
    /** What goes in its place. */
    new: string;
    in?: In;
  }, ctx) =>
    change(
      ctx,
      document,
      (doc) => {
        const at = doc.text.indexOf(old);
        if (at < 0) {
          return `The text to replace isn't in ${link(doc)}: read it again (read_document) and ` +
            "copy it exactly.";
        }
        if (doc.text.indexOf(old, at + 1) >= 0) {
          const times = doc.text.split(old).length - 1;
          return `The text to replace occurs ${times > 1 ? `${times} times` : "more than once"} ` +
            `in ${link(doc)}: give more of what's around it.`;
        }
        return { text: doc.text.slice(0, at) + next + doc.text.slice(at + old.length) };
      },
      "edit",
      there,
    ),
});
