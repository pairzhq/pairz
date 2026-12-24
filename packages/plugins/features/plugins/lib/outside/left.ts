/**
 * What an import leaves out of a folder from outside, and why: said to
 * whoever approves it, so nothing goes missing without a word.
 */
import { say } from "../web/words.ts";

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
  /** Something its own app has and this one hasn't: programs, themes, monitors, language servers. */
  | "nomatch"
  /** What it would charge. */
  | "price"
  /** An agent's or a command's tools and model, by another app's names. */
  | "tools"
  /** Pictures and other files that aren't text. */
  | "nottext"
  /** A link to something else, or a path that isn't a plain one inside the folder. */
  | "path"
  /** Its name, description, text or size isn't what one may be here: `detail` says which. */
  | "unfit"
  /** In no skill or agent of it, so nothing here reads it. */
  | "unused";

/** Those that say something was lost which someone might count on. */
const WARNS: readonly LeftWhy[] = ["guard"];

/** What was left out, that which warns before the rest, so no pile of files hides it. */
export const warnsFirst = (left: Left[]): Left[] => {
  const warns = ({ why }: Left) => WARNS.includes(why);
  return [...left.filter(warns), ...left.filter((one) => !warns(one))];
};

const WORDS: Record<LeftWhy, Parameters<typeof say>[0]> = {
  local: "leftLocal",
  transport: "leftTransport",
  address: "leftAddress",
  setting: "leftSetting",
  hook: "leftHook",
  guard: "leftGuard",
  nomatch: "leftNomatch",
  price: "leftPrice",
  tools: "leftTools",
  nottext: "leftNottext",
  path: "leftPath",
  unfit: "leftUnfit",
  unused: "leftUnused",
};

/** One of them in words: `files: a server that runs on someone's own computer (npx)`. */
export const leftSaid = ({ what, why, detail }: Left): string =>
  `${what}: ${say(WORDS[why])}${detail ? ` (${detail})` : ""}`;

/** What's never a reason that nothing could be brought. */
const ASIDE: readonly LeftWhy[] = ["price", "tools", "nottext", "path", "unused"];

/** What there was where nothing could be brought, a line each, for the refusal. */
export const whyNothing = (left: Left[]): string =>
  left.filter(({ why }) => !ASIDE.includes(why)).slice(0, 10)
    .map((one) => `\n- ${leftSaid(one)}`).join("");
