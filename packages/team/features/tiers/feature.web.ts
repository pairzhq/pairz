/**
 * Tiers' web front end, for the browser.
 *
 * - **The org page's Agents section** (the web shell's `orgSettings`, at
 *   `/org?tab=models`): the tiers as cards, each with what a typical message
 *   comes to and each kind of work's model; making one the default,
 *   customizing one (each kind's models, in the order they're tried, any of
 *   them first), making new ones, putting them in order, taking them away,
 *   what members can use; and the org's team under them.
 * - **Beside the send button** (chat's `composerControls`): the tier a chat
 *   runs on, to switch it there, or on home the person's default.
 * - **On a space's Members tab** (spaces' `spaceAgents`): the tier new chats
 *   there start on, for its managers to change, and on each agent its model
 *   there and its kind of work.
 * - **For a new org** (`tiers.setup`, a step of chat's `welcome` for its
 *   owners and admins): the tiers as one short choice.
 * - **For team's front end** (`agentKinds`): where to read the kinds of work,
 *   so making an agent asks for its kind instead of a model.
 * - **For computers' front end** (`planList`): the plans Your AI shows, from
 *   `modelChoice.harnesses`, in the plans' order.
 *
 * Models are chosen with team's picker (`model.pick`, with `plans`: each
 * model saying how it's paid for). Add it beside them:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, teamWeb, tiersWeb], root });
 * ```
 */
import type { Feature } from "pairz";

export default {
  requires: ["tiers", "web-shell", "spaces-web", "team-web"],
} satisfies Partial<Feature>;
