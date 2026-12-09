/**
 * Work (`@pairz/work`): kanban boards and shared Markdown documents, in a
 * space, for people and agents. `boards` (a board's columns and cards, and
 * the tools agents move them with) and `documents` (Markdown with versions,
 * merged when two edit at once, and who has one open), each a feature of its
 * own beside Pairz's `chat` and `spaces`, which they require:
 *
 * ```ts
 * import { boards, documents } from "@pairz/work";
 *
 * const runtime = await createRuntime({ store, features: [models, chat, ...access, boards, documents, app] });
 * ```
 *
 * Their web front ends are `@pairz/work/web`; their shapes,
 * `@pairz/work/contract`.
 */
import type { Feature } from "pairz";
import boardsFeature from "./.pairz/build/features/boards/mod.ts";
import documentsFeature from "./.pairz/build/features/documents/mod.ts";

export * from "./contract.ts";

/**
 * Boards: kanban boards in a space, for people and agents, the team's
 * operational source of truth: one real outcome per card, with its owner,
 * what done looks like, an honest column, and any blocker.
 *
 * - **Boards** (`board`) live in a space, with their columns in order (a new
 *   one starts with Backlog, To do, Doing, Blocked, In review and Done);
 *   **cards** (`card`) are on a board, in a column, at an order there. Both
 *   are shared in spaces, so the spaces feature's rules keep every read and
 *   write to what the actor reaches: everyone there reads them, its editors
 *   change them.
 * - **People** use the Actions: `board.create`, `board.update` (its name,
 *   description and columns: added, renamed, reordered, removed when empty
 *   or with their cards moved elsewhere), `board.delete` (with its cards),
 *   `card.create`, `card.update` (`null` clears a field), `card.move` (to a
 *   column, before or after a card, or at its top or bottom) and
 *   `card.delete`. What several documents must agree on commits together.
 *   Nothing outside writes either directly (the REST API, a browser's
 *   socket): only these Actions keep a board's columns and its cards' order
 *   agreeing.
 * - **Agents** get tools wherever their conversation is in a space:
 *   `list_boards`, `read_board`, `create_board`, `create_card`,
 *   `update_card`, `move_card`, naming people and agents as people do.
 *
 * Its front end is `boardsWeb` (`@pairz/work/web`).
 *
 * ```ts
 * features: [models, chat, ...access, boards]
 * ```
 */
export const boards: Feature = boardsFeature;

/**
 * Documents: shared Markdown in a space, for people and agents: the
 * canonical artifact of the thing being made, and its working memory.
 *
 * - **Every save is a version** (`documentVersion`): who changed what and
 *   when, and how many lines; an old one comes back as a new one
 *   (`document.restore`).
 * - **Two at once:** a save says the version it started from (`base`). If
 *   someone saved since, the changes are merged line by line against it:
 *   saved together where they touch different lines, refused with
 *   `conflict` where they touch the same ones, for the person to settle.
 * - **Before it happens:** who has a document open, and who's editing it,
 *   is live (`documentPresence`, kept in memory only), on its page.
 * - **People's Actions:** `document.create`, `document.save`,
 *   `document.rename`, `document.delete`, `document.restore`, and
 *   `document.presence` (open, editing, gone).
 * - **Agents' tools,** wherever a conversation is in a space:
 *   `list_documents`, `read_document`, `write_document`,
 *   `append_document`, `edit_document`. Each change reads and writes in one
 *   transaction, so agents never conflict, and it's a version like any.
 * - **Shared in spaces** (spaces' `shared` resource): the access feature's
 *   rules keep every read and write to what the actor reaches; a viewer
 *   reads, an editor writes, and anyone who reads a document may say
 *   they're there. Nothing outside writes them directly (the REST API, a
 *   browser's socket): only the Actions keep every save a version, by whom
 *   it was.
 *
 * Its front end is `documentsWeb` (`@pairz/work/web`); what other code may
 * import, `@pairz/work/contract`.
 *
 * ```ts
 * features: [models, chat, ...access, documents]
 * ```
 */
export const documents: Feature = documentsFeature;
