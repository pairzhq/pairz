/**
 * Column actions' web front end: "When a card enters", in each column's
 * menu (boards' `boardColumnItems`), and a mark on a column that has an
 * action, which opens the same. There, what the column does: each action
 * with whether it's on, how its last run went, its page with its runs, and
 * "Run now" about a card they pick; and a new one, set up in routines' own
 * form, which offers the card's parts and the board's fields to fill in.
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, routinesWeb, boardsWeb, columnActionsWeb], root });
 * ```
 */
import type { Feature } from "pairz";

export default {
  requires: ["column-actions", "boards-web", "routines-web"],
} satisfies Partial<Feature>;
