/**
 * What an import leaves out of a folder from outside, and why: said to
 * whoever approves it, so nothing goes missing without a word.
 */
export type Left = {
  /** A file, a folder (`docs/`), a server or a part, as it's called there. */
  what: string;
  why: LeftWhy;
  /** What of it: an agent's tools, a hook's events, what's wrong with a skill. */
  detail?: string;
};

export type LeftWhy =
  /** A server that runs as a command on someone's computer. */
  | "local"
  /** A server that speaks an older kind of connection. */
  | "transport"
  /** A server's address that isn't one on the open web, over https. */
  | "address"
  /** It needs a setting that only its own app asks for. */
  | "setting"
  /** Code its own app runs as things happen. */
  | "hook"
  /** The same, where it could stop something: that protection is gone. */
  | "guard"
  /** Programs of its own. */
  | "program"
  /** Something its own app has and this one hasn't: themes, monitors, language servers. */
  | "nomatch"
  /** Ids of apps inside another app (`.app.json`). */
  | "apps"
  /** What it would charge. */
  | "price"
  /** An agent's or a command's tools and model, by another app's names. */
  | "tools"
  /** Pictures and other files that aren't text. */
  | "nottext"
  /** A link to another file. */
  | "link"
  /** A path that leaves the folder, or isn't a plain one. */
  | "path"
  /** Too long. */
  | "size"
  /** Its name, description or text isn't what one may be. */
  | "unfit"
  /** The rest was kept: only its description was made shorter. */
  | "shortened"
  /** Nothing uses it. */
  | "unused";

/** Those that say something was lost which someone might count on. */
const WARNS: readonly LeftWhy[] = ["guard"];

/** What was left out, that which warns before the rest, so no pile of files hides it. */
export const warnsFirst = (left: Left[]): Left[] => {
  const warns = ({ why }: Left) => WARNS.includes(why);
  return [...left.filter(warns), ...left.filter((one) => !warns(one))];
};
