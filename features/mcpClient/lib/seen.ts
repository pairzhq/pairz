/**
 * Integrations from before each kept a list of who sees it (up to rc.134: a
 * space, `*`, the org's, or `@`, one person's own), and the connections to
 * them: one's own is in their Personal space now.
 */
import type { Doc, Reshape } from "../../../runtime/mod.ts";
import { personalOf } from "../../spaces/contract.ts";

/** One person's own, as rc.134 said where it was. */
const SELF = "@";

const reshape = (collection: string, whose: "by" | "person"): Reshape => ({
  collection,
  doc: (doc: Doc) =>
    typeof doc.in === "string"
      ? { ...doc, in: [doc.in === SELF ? personalOf(String(doc[whose])) : doc.in] }
      : undefined,
  back: (doc: Doc) => {
    if (!Array.isArray(doc.in)) return undefined;
    const [first] = doc.in;
    return { ...doc, in: first === personalOf(String(doc[whose])) ? SELF : first };
  },
});

export const reshapes: Record<string, Reshape> = {
  "mcpServer.seen": reshape("mcpServer", "by"),
  "mcpConnection.seen": reshape("mcpConnection", "person"),
};
