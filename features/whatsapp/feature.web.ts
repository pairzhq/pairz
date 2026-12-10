/**
 * WhatsApp's web front end, for the browser: a space's WhatsApp tab
 * (spaces' `spaceTabs`): its number (connecting one, by those who manage
 * the space; its webhook; replacing its token; disconnecting it), and your
 * phone: linking it with a code you send from WhatsApp, and where your
 * messages go; and, in the command palette, getting there from a space.
 * Add it beside the web shell and spaces' front end:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, whatsappWeb], root });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

export default {
  requires: ["whatsapp", "web-shell"],
} satisfies Partial<Feature>;
