/**
 * Skills from before each kept a list of who sees it (up to rc.134: the one
 * space it was in, or `*`, the org's). Guests read the org's then, so those
 * say so; one made since is theirs once someone marks it.
 */
import type { Doc, Reshape } from "../../../runtime/mod.ts";
import { ALL, GUESTS } from "../../spaces/contract.ts";

const listed = ({ in: at, ...doc }: Doc): Doc | undefined =>
  typeof at === "string" ? { ...doc, in: at === ALL ? [ALL, GUESTS] : [at] } : undefined;

export const reshapes: Record<string, Reshape> = {
  "skill.seen": {
    collection: "skill",
    doc: listed,
    back: ({ in: list, ...doc }) => Array.isArray(list) ? { ...doc, in: list[0] } : undefined,
  },
  // A file says the skill's place, which guests read with it.
  "skillFile.seen": {
    collection: "skillFile",
    doc: (doc) => doc.in === ALL ? { ...doc, in: GUESTS } : undefined,
    back: (doc) => doc.in === GUESTS ? { ...doc, in: ALL } : undefined,
  },
};
