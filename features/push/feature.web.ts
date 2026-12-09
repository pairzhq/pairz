/**
 * Push notifications' web front end, for the browser: Notifications
 * (`/notifications`), in the person's menu, where they turn them on for this
 * device and off for any of theirs. Add it beside the web shell:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, pushWeb], root });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default { requires: ["push", "web-shell"] } satisfies Partial<Feature>;
