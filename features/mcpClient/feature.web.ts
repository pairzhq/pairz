/**
 * MCP client's web front end, for the browser: Integrations, in three places
 * and one list (lib/web/integrations.tsx), each row saying where it stands
 * for the person reading (`mcp.here`, by one rule) and opening its own
 * screen in place (the web shell's items: `?item=`):
 *
 * - a space's Toolbox → Integrations (spaces' `spaceTabs`, `under: "toolbox"`):
 *   the space's, the org's and the person's own; its managers install there,
 *   choosing how each is used (each person signs in, one account for the
 *   space, or no sign-in), and set up one that needs a client of its own;
 * - Profile → Toolbox → Integrations (the web shell's `userMenu`,
 *   `/settings/connected-tools`): the person's own accounts, wherever they
 *   work, connecting one by its address (a sign-in on the app's page, or an
 *   API key), and what's installed for everyone;
 * - Manage organization → Integrations (the web shell's `orgSettings`): what's
 *   installed for everyone, and, for its owners and admins, whether spaces
 *   install their own and what waits for their yes.
 *
 * And over the composer (chat's `composerNotes`): "Can use N", the
 * integrations ready there and the space's skills, searchable, with a chip
 * for each that needs the person. Add it beside the web shell and spaces'
 * front end:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, mcpClientWeb], root });
 * ```
 */
export default {} as const;
