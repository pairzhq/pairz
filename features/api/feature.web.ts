/**
 * The developer API's web front end, for the browser: a space's API tab
 * (spaces' `spaceTabs`), where a person makes keys for their code there,
 * picking what each may use from presets (the `apiPresets` resource) or one
 * by one, sees its secret once, follows when each was last used, reads each
 * one's reference and revokes it; with what to paste in a terminal to try
 * it; the space's keys among its members (spaces' `spaceMembers`), where its
 * managers revoke them too; and, in the command palette, a space's keys.
 * Add it beside the web shell and spaces' front end:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, apiWeb], root });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["api", "web-shell"] } satisfies Partial<Feature>;
