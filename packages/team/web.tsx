/**
 * Team's front ends, for the browser (`@pairz/team/web`): `teamWeb` (an
 * agent's page, making one, adding one to a space, agents in the palette)
 * and `tiersWeb` (the org page's Agents' models, and a space's). Add them
 * beside the web shell's and spaces':
 *
 * ```ts
 * import { teamWeb, tiersWeb } from "@pairz/team/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, teamWeb, tiersWeb], root });
 * ```
 */
export { teamWeb } from "./features/team/web.ts";
export { tiersWeb } from "./features/tiers/web.ts";
