/**
 * MCP client's web front end, for the browser: Connected tools, the person's
 * page (`/connected-tools`, a tab of their Settings through the web shell's
 * `userMenu`): every app they connected, how each stands, its tools with a
 * switch each, connecting another (the catalog's, or one by its address, with
 * a sign-in on the app's page or an API key), signing in again, and
 * disconnecting; and a space's Tools tab (spaces' `spaceTabs`): the apps
 * shared there, which everyone's agents in it use, and the person's own
 * there, its managers sharing one or stopping. Add it beside the web shell
 * and spaces' front end:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, mcpClientWeb], root });
 * ```
 */
export default {} as const;
