/** `append_document`, for agents: text added to the end of a document. */
import { tool } from "pairz/features/chat/contract";
import { change, ELSEWHERE, type In, inSpace } from "../../lib/tools.ts";

export default tool({
  code: true,
  offer: inSpace,
  description: "Add text to the end of a document of this space (by its title or id), after a " +
    "blank line. Markdown." + ELSEWHERE,
  // At most 4 × LIMIT characters (tests/documents/limits.test.ts).
  run: ({ document, text, in: there }: {
    /**
     * Its title or id.
     * @minLength 1
     */
    document: string;
    /**
     * @minLength 1
     * @maxLength 409600
     */
    text: string;
    in?: In;
  }, ctx) =>
    change(
      ctx,
      document,
      (doc) => {
        const was = doc.text.replace(/\s+$/, "");
        return { text: was ? `${was}\n\n${text.replace(/^\n+/, "")}` : text };
      },
      "append",
      there,
    ),
});
