/**
 * Boards' web front end, for the browser:
 *
 * - **A space's Board tab** (spaces' `spaceTabs`): its boards; with one, the
 *   board itself; with none, what a board is for and one made in a click.
 *   Beside a chat (the side panel), the same, compact: columns stacked.
 * - **A board's page** (`/board/<id>`, kind `board`; `?card=` opens a card):
 *   its name renamed in place, what it's for, its fields (set in a sheet,
 *   from its menu), filters (owner, label, field, words),
 *   "New card", and its columns side by side, cards dragged within and
 *   across them by pointer (touch too) or moved by keyboard, a quick add at
 *   each column's foot, columns added, renamed, moved and removed, each
 *   column's menu taking what other features add (`boardColumnItems`).
 * - **A card's details:** a dialog (a sheet on a phone): its title, column,
 *   owner, labels, due date, the board's own fields and Markdown
 *   description, deleting it.
 * - **The command palette** (the web shell's `palette`): a board to go to, a
 *   new card on the one open, a new board.
 * - **In a conversation** (chat's `toolViews`): an agent's call to a board's
 *   tool, as what it changed, linking to the board.
 *
 * The empty tab's line about agents is the app's: `boardsText: { agentHint: "…" }` (a resource).
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, boardsWeb], root });
 * ```
 */
import type { Feature } from "pairz";

export default { requires: ["boards", "web-shell"] } satisfies Partial<Feature>;
