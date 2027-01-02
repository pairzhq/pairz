/**
 * Workflows' web front end, for the browser:
 *
 * - **The Workflows tab** of a space, and of the org (spaces' `tabs`): the workflows
 *   seen there, each with who else sees it; with one,
 *   its board; with none, what a workflow is for and one made in a click.
 *   Beside a chat (the side panel), the same, compact: columns stacked.
 * - **A workflow's page** (`/workflow/<id>`, kind `workflow`; `?in=` a space's own cards, else
 *   all its reader sees, each saying whose it is; `?card=` opens a card, `?setup=` its Setup, at
 *   a column; an address from before, `/board/<id>`, leads there):
 *   its name renamed in place, what it's for, filters (space, owner, label, field, words),
 *   "New card", and its columns side by side, cards dragged within and
 *   across them by pointer (touch too) or moved by keyboard, a quick add at
 *   each column's foot, columns added, renamed, moved and removed.
 * - **Setup**, on that page: the process in one place. Its columns, each with its stage and
 *   what other features set there (`workflowColumnItems`), its cards' fields, who sees it, who
 *   sees every card, and deleting it.
 * - **A card's details:** a dialog (a sheet on a phone): its title, column,
 *   whose it is, owner, labels, due date, the workflow's own fields (the cards it points
 *   to, found by title) and Markdown description, what points to it, deleting it.
 * - **The command palette** (the web shell's `palette`): a workflow to go to, a
 *   new card on the one open, a new workflow.
 * - **In a conversation** (chat's `toolViews`): an agent's call to a workflow's
 *   tool, as what it changed, linking to the workflow.
 *
 * The empty tab's line about agents is the app's: `workflowsText: { agentHint: "…" }` (a resource).
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, workflowsWeb], root });
 * ```
 */
import type { Feature } from "pairz";

export default { requires: ["workflows", "web-shell"] } satisfies Partial<Feature>;
