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
 * - **Seen by** a space, several, or all of them (`in`, a list; spaces'
 *   `shared` resource): the access feature's rules keep every read and write
 *   to what the actor reaches; a viewer reads, an editor of a space that sees
 *   one writes, and anyone who reads it may say they're there. Who may in
 *   every space on its list deletes it and says who sees it (`seen.set`),
 *   its history with it. In the org's page, and by who runs the org, one is
 *   made for all spaces. Nothing outside writes them directly (the REST API, a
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
import { failure, type Feature } from "pairz";
import { listing } from "pairz/features/spaces/contract";

/** Its collections. */
const OWN = ["document", "documentVersion", "documentPresence"];

export default {
  requires: ["chat", "spaces"],
  reshapes: { "document.seen": listing("document") },
  // Only the Actions change them: a write from outside (`direct`) would be a save with no
  // version, a version by someone else, or someone else's presence.
  guard: (_actor, { collection, access, direct }) => {
    if (OWN.includes(collection) && direct && access === "write") {
      throw failure("forbidden", "Documents change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
