import { personalOf } from "../../lib/personal.ts";
import { placePath } from "../../lib/places.ts";

/** A tab of the person's own Personal space. */
const yours = (tab: string) => (person: string) => placePath(personalOf(person), tab);

// What was a page of the person's own, and is now a tab of their Personal space.
export default {
  "/computers": yours("computer"),
  "/settings/computers": yours("computer"),
  "/connected-tools": yours("tools"),
  "/settings/connected-tools": yours("tools"),
  "/settings/toolbox": yours("tools"),
};
