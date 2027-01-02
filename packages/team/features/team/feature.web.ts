/**
 * Team's web front end, for the browser: making and changing agents. Each
 * agent has a page (`/agent/<id>`, kind `agent`): who it is, where it works,
 * what it's told; changed in place and deleted by those who manage every
 * space it works in, the app's by who runs the org (a manager starts a new
 * one from it). Adding an agent to a space, or to all of them (`agent.add`:
 * one the person has met, or a new one made there, its instructions written
 * for them if they like) is the Agents tab of spaces' invite surface
 * (spaces' `spaceInvite` resource, named here; Personal spaces too). In
 * the command palette (`agent.palette`): agents to go to, adding one,
 * making one, making one the default responder, and what to do with the one
 * open. Chat's front end shows agents in chats; spaces' adds them. Other
 * front ends choose a model with the same picker (`model.pick`: item
 * `{ value }`, hints `{ action, input, look? }`, calling `action` with what's
 * chosen). Add it beside them:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, spacesWeb, teamWeb], root });
 * ```
 */
import type { Feature } from "pairz";

export default { requires: ["team", "web-shell"] } satisfies Partial<Feature>;
