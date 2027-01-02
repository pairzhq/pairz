/**
 * Workflows: columns that cards go through, in a space, for people and
 * agents, the team's operational source of truth: one real outcome per card,
 * with its owner, what done looks like, an honest column, and any blocker.
 * The workflow is what's saved; its board is how people look at its cards.
 *
 * - **Workflows** (`workflow`) say who sees them (one space, several, or all:
 *   the spaces feature's list), with their columns in order (a new
 *   one starts with Backlog, To do, Doing, Blocked, In review and Done),
 *   each under a name of its own and standing for one of six stages of work
 *   (`STAGES`), so what's under way is known whatever a column is called;
 *   **cards** (`card`) are in a workflow, in a column, at an order there. A
 *   workflow may have fields of its own (text, a number, a date, a choice, a
 *   checkbox, a link, other cards), which its cards hold values for: a price, a page
 *   count, the site to look at, the epic it's part of. One marked required is needed to leave the
 *   first column. One taken off leaves its values on the cards, and shows
 *   them again once it's back. The spaces feature's rules keep every read and
 *   write to what the actor reaches.
 * - **In several spaces**, a workflow is one process: its columns, fields and
 *   what they start are the same for all, and whoever may write in every one of
 *   them sets it up. Each card is for a space of those, several, or all
 *   (`own`), and a space sees its own; the spaces the workflow says (`watch`)
 *   see every card. A space that comes off the list no longer sees it; its
 *   cards stay as they were, and show again once it's back.
 * - **A card points to others** (a field of type `card`) wherever they are, and each
 *   says what points to it. Whoever can't see the other end reads that there's a card
 *   they can't see, and nothing more (`card.links`).
 * - **People** use the Actions: `workflow.create`, `workflow.update` (its name,
 *   description and columns: added, renamed, reordered, removed when empty
 *   or with their cards moved elsewhere; its fields, and who sees every card),
 *   `workflow.delete` (with its cards),
 *   `card.create`, `card.update` (`null` clears a field), `card.move` (to a
 *   column, before or after a card, or at its top or bottom; unless given, the
 *   top of a finished column and the bottom of any other) and
 *   `card.delete`; and `seen.set` for who sees either. What several documents must agree on commits together.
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
 *   one off asks first, and sets it in the workflow's Setup on the web, by
 *   `workflowColumnItems` (both in the contract).
 *
 * Its front end is `workflowsWeb` (`@pairz/work/web`).
 *
 * ```ts
 * features: [models, chat, ...access, workflows]
 * ```
 */
import { failure, type Feature, type Filter } from "pairz";
import { reshapes } from "./lib/renamed.ts";

const NONE: Filter = { _id: { $in: [] } };

export default {
  requires: ["chat", "spaces"],
  // Everything stored that said `board`, this feature's and others', says `workflow`.
  reshapes,
  upgrades: ["board.upgradeStages"],
  guard: (_actor, { collection, access, direct }) => {
    // A link names two cards, and its reader may see only one: nobody reads it as it is
    // (`card.links` says what each may see), or writes it but through the Actions.
    if (collection === "cardLink") return NONE;
    // Only the Actions change them: a write from outside (`direct`) could leave a card in a
    // column its workflow doesn't have, or two at one place.
    if ((collection === "workflow" || collection === "card") && direct && access === "write") {
      throw failure("forbidden", "Workflows and cards change through their Actions.", {
        public: true,
      });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
