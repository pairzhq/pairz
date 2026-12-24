/**
 * `save_file`: a file sent in a chat (by the id its message shows the agent)
 * put in the space's folder, a write like any other.
 */
import type { File } from "../../../chat/contract.ts";
import { tool } from "../../../chat/contract.ts";
import { type Computer, nameAsPath, on } from "../../lib/on.ts";
import { WORK, type Written } from "../../lib/workloads.ts";

export default tool({
  outside: false,
  description: "Saves a file sent in this chat into this space's folder on a computer, where " +
    "commands and the other tools reach it (a zip to unpack, data to work on, an image to edit). " +
    "file: its id, as its message shows it ([file … id …], or [sent: …, id …] for one you sent: " +
    "from one computer to another, say). path: where in the folder " +
    "(default: its name, at the top); a file there is replaced.",
  run: async (input: {
    /**
     * The file's id, from its message.
     * @minLength 1
     */
    file: string;
    /** @minLength 1 */
    path?: string;
    computer?: Computer;
  }, ctx) => {
    // As the agent reads it: a file of a chat it reaches, sent (a draft is its sender's alone).
    const found = await ctx.db.collection<File>("file").findOne({ _id: input.file });
    if (!found) {
      return `Error: there's no file "${input.file}" here: give the id its message shows ` +
        "(file-…).";
    }
    const path = input.path ?? nameAsPath(found.name);
    const answer = await on(ctx, WORK.filesWrite, {
      path,
      content: found.data,
      encoding: "base64",
      ...(input.computer ? { computer: input.computer } : {}),
    }, { kind: "writes", detail: `save ${found.name} as ${path}` });
    return answer && typeof answer === "object" && "size" in answer
      ? { ...(answer as Written), file: found.name }
      : answer;
  },
});
