/**
 * Workflows: columns that cards go through, in a space, for people and
 * agents, the team's operational source of truth: one real outcome per card,
 * with its owner, what done looks like, an honest column, and any blocker.
 * The workflow is what's saved; its board is how people look at its cards.
 *
 * - **Workflows** (`workflow`) live in a space, with their columns in order (a new
 *   one starts with Backlog, To do, Doing, Blocked, In review and Done),
 *   each under a name of its own and standing for one of six stages of work
 *   (`STAGES`), so what's under way is known whatever a column is called;
 *   **cards** (`card`) are in a workflow, in a column, at an order there. A
 *   workflow may have fields of its own (text, a number, a date, a choice, a
 *   checkbox, a link), which its cards hold values for: a price, a page
 *   count, the site to look at. One marked required is needed to leave the
 *   first column. One taken off leaves its values on the cards, and shows
 *   them again once it's back. Both
 *   are shared in spaces, so the spaces feature's rules keep every read and
 *   write to what the actor reaches: everyone there reads them, its editors
 *   change them.
 * - **People** use the Actions: `workflow.create`, `workflow.update` (its name,
 *   description and columns: added, renamed, reordered, removed when empty
 *   or with their cards moved elsewhere; and its fields), `workflow.delete` (with its cards),
 *   `card.create`, `card.update` (`null` clears a field), `card.move` (to a
 *   column, before or after a card, or at its top or bottom; unless given, the
 *   top of a finished column and the bottom of any other) and
 *   `card.delete`. What several documents must agree on commits together.
 *   Nothing outside writes either directly (the REST API, a browser's
 *   socket): only these Actions keep a workflow's columns and its cards' order
 *   agreeing.
 * - **Agents** get tools wherever their conversation is in a space:
 *   `list_workflows`, `read_workflow`, `create_workflow`, `update_workflow`,
 *   `create_card`, `update_card`, `move_card`, naming people, agents and
 *   fields as people do. Each turn they know that space's workflows, what each
 *   is for, and its cards under way or blocked (the `workflows` context), so
 *   long work keeps to its goal however much is said since.
 * - **Other features** may use a workflow's columns and fields (a routine that
 *   starts when a card enters one): each says so in `workflowUses`, so taking
 *   one off asks first, and adds its settings to a column's menu on the web
 *   in `workflowColumnItems` (both in the contract).
 *
 * Its front end is `workflowsWeb` (`@pairz/work/web`).
 *
 * ```ts
 * features: [models, chat, ...access, workflows]
 * ```
 */
import { failure, type Feature } from "pairz";
import { reshapes } from "./lib/renamed.ts";

export default {
  requires: ["chat", "spaces"],
  // Everything stored that said `board`, this feature's and others', says `workflow`.
  reshapes,
  upgrades: ["board.upgradeStages"],
  // Only the Actions change them: a write from outside (`direct`) could leave a card in a column
  // its workflow doesn't have, or two at one place.
  guard: (_actor, { collection, access, direct }) => {
    if ((collection === "workflow" || collection === "card") && direct && access === "write") {
      throw failure("forbidden", "Workflows and cards change through their Actions.", {
        public: true,
      });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
