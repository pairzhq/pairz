/**
 * The team feature's contract: the shape of an agent people made, and of the
 * hints its model picker takes on the web. The rest is reached by name: its
 * collection `agent`, its queries (`agent.known`, `agent.options`), its
 * Actions (`agent.create`, `agent.update`, `agent.delete`, `agent.draft`),
 * and on the web its View `model.pick` (team-web's): the picker an agent's
 * model is chosen with, for other front ends' pages.
 */
export type { AgentDoc } from "./collections/agent.ts";
export type { ModelPick } from "./lib/web/model-pick.tsx";

/**
 * An `agentPanels` resource (a front end's): a View drawn on an agent's page,
 * such as the integrations it may use. Its item is `{ _id }` (the agent), its
 * hints `{ agent, edits, save }`: what the agent is, whether the person may
 * change it, and `save(integrations)`, which keeps the ones it may use (null:
 * all its person has).
 */
export type AgentPanel = { view: string; order?: number };
export { INSTRUCTIONS_LIMIT, type TeamSettings } from "./lib/limits.ts";
