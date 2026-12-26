/**
 * Skills' web front end, for the browser: a space's Skills, in its Plugins (spaces'
 * `spaceTabs`: its own skills and the app's, each opening its page; those
 * who manage it write one from a SKILL.md or field by field), a skill's
 * page (`/skill/<id>`: what it says, its files as tabs, changed in place
 * and deleted by its managers), the command palette's (the web shell's
 * `palette`: the tab, a skill to read, a new one, and what to do with the
 * one open), and an agent reading one, in a conversation (chat's
 * `toolViews`). Add it beside the web shell:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, skillsWeb], root });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["skills", "web-shell"] } satisfies Partial<Feature>;
