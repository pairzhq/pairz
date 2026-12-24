/**
 * Routines' web front end, for the browser: a space's Routines tab
 * (spaces' `spaceTabs`: each routine who it asks, when it runs next and
 * how its last run went; "Run now", pausing and resuming from its row; a new
 * one with a friendly schedule picker, or what starts it, from scratch or an
 * example), a
 * routine's page (`/routine/<id>`: what it does, its next runs, its runs
 * with their chats; changed in place, taken over when its maker left), the
 * command palette's (the web shell's `palette`), and a routine an agent made
 * from a conversation (chat's `toolViews` for `schedule_routine`). Add it
 * beside the web shell:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, routinesWeb], root });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["routines", "web-shell"] } satisfies Partial<Feature>;
