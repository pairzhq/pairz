/**
 * How what rc.134 stored becomes what this release reads: a routine said the one space it was in,
 * and how its last run went, which its runs say. Its timer, its runs and what they wait on are as
 * they were: what's due, or waits for a yes, goes on.
 */
import type { Reshape } from "../../../runtime/mod.ts";
import { listing } from "../../spaces/contract.ts";

const list = listing("routine");

export const reshapes: Record<string, Reshape> = {
  "routine.seen": {
    ...list,
    doc: (routine) => {
      const now = list.doc(routine);
      if (!now) return undefined;
      const { last: _, _id, ...kept } = now;
      return { ...kept, _id };
    },
  },
};
