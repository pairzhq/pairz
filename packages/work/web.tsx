/**
 * Work's front ends, for the browser (`@pairz/work/web`): boards' (a space's Board tab, a
 * board's page, cards) and documents' (a space's Documents tab, the editor, history). Add them
 * beside the web shell's:
 *
 * ```ts
 * import { boardsWeb, documentsWeb } from "@pairz/work/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, boardsWeb, documentsWeb], root });
 * ```
 */
import type { Feature } from "pairz";
import boardsWebFeature from "./.pairz/build/features/boards/web.ts";
import documentsWebFeature from "./.pairz/build/features/documents/web.ts";

/**
 * Boards' web front end, for the browser:
 *
 * - **A space's Board tab** (spaces' `spaceTabs`): its boards; with one, the
 *   board itself; with none, what a board is for and one made in a click.
 *   Beside a chat (the side panel), the same, compact: columns stacked.
 * - **A board's page** (`/board/<id>`, kind `board`; `?card=` opens a card):
 *   its name renamed in place, what it's for, filters (owner, label, words),
 *   "New card", and its columns side by side, cards dragged within and
 *   across them by pointer (touch too) or moved by keyboard, a quick add at
 *   each column's foot, columns added, renamed, moved and removed.
 * - **A card's details:** a dialog (a sheet on a phone): its title, column,
 *   owner, labels, due date and Markdown description, deleting it.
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
export const boardsWeb: Feature = boardsWebFeature;

/**
 * Documents' web front end, for the browser: a space's Documents tab
 * (spaces' `spaceTabs`: its documents, a new one in a click, and, beside a
 * chat, the same compact, a document opening there to read), a document's
 * page (`/document/<id>`: the title in place, a Markdown editor with
 * Write / Preview / Split, ⌘S saving each version, a draft kept in the
 * browser, who else is in it, the conflict screen when two saves clash, and
 * History in a drawer: every version, its changes, restoring one), the
 * command palette's (the web shell's `palette`: going to a document, a new
 * one here, and what to do with the one open), and agents' calls to the
 * documents tools in a conversation, as compact cards (chat's `toolViews`).
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, documentsWeb], root });
 * ```
 */
export const documentsWeb: Feature = documentsWebFeature;
