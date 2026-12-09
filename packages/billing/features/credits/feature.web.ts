/**
 * Credits' web front end: the org page's Billing section (the web shell's
 * `orgSettings`): what the org has and how it'll be spent, adding credits and
 * redeeming a gift code, its plan, its month's budget and its history; for
 * platform staff, setting all of that by hand. And a short note above where
 * you type (chat's `composerNotes`), so people know before they send that the
 * org is out, or running low. Add it beside the web shell, where the browser
 * draws. As a team org starts (chat's `welcome`), choosing its plan
 * (`billing.setup`).
 */
import type { Feature } from "pairz";

export default { requires: ["credits", "web-shell"] } satisfies Partial<Feature>;
