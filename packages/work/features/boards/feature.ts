import { failure, type Feature } from "pairz";

export default {
  requires: ["chat", "spaces"],
  // Only the Actions change them: a write from outside (`direct`) could leave a card in a column
  // its board doesn't have, or two at one place.
  guard: (_actor, { collection, access, direct }) => {
    if ((collection === "board" || collection === "card") && direct && access === "write") {
      throw failure("forbidden", "Boards and cards change through their Actions.", {
        public: true,
      });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
