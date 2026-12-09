import { failure, type Feature } from "pairz";

/** Its collections. */
const OWN = ["document", "documentVersion", "documentPresence"];

export default {
  requires: ["chat", "spaces"],
  // Only the Actions change them: a write from outside (`direct`) would be a save with no
  // version, a version by someone else, or someone else's presence.
  guard: (_actor, { collection, access, direct }) => {
    if (OWN.includes(collection) && direct && access === "write") {
      throw failure("forbidden", "Documents change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
