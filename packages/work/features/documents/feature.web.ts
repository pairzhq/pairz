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
import type { Feature } from "pairz";

export default { requires: ["documents", "web-shell"] } satisfies Partial<Feature>;
