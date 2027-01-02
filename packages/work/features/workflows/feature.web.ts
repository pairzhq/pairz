/**
 * Workflows' web front end, for the browser:
 *
 * - **A space's Workflows tab** (spaces' `spaceTabs`): its workflows; with one,
 *   its board; with none, what a workflow is for and one made in a click.
 *   Beside a chat (the side panel), the same, compact: columns stacked.
 * - **A workflow's page** (`/workflow/<id>`, kind `workflow`; `?card=` opens a card; an
 *   address from before, `/board/<id>`, leads there):
 *   its name renamed in place, what it's for, its fields (set in a sheet,
 *   from its menu), filters (owner, label, field, words),
 *   "New card", and its columns side by side, cards dragged within and
 *   across them by pointer (touch too) or moved by keyboard, a quick add at
 *   each column's foot, columns added, renamed, moved and removed, each
 *   column's menu taking what other features add (`workflowColumnItems`).
 * - **A card's details:** a dialog (a sheet on a phone): its title, column,
 *   owner, labels, due date, the workflow's own fields and Markdown
 *   description, deleting it.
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
