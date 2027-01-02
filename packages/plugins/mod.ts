/**
 * Plugins (`@pairz/plugins`): what goes together (a skill, agents,
 * integrations, boards, routines and what using them costs), installed in a
 * space in one step. One feature, `plugins`, beside Pairz's `chat` and
 * `spaces`, which it requires; what a plugin may bring follows what else the
 * app has: `@pairz/team` for agents, `@pairz/work` for workflows.
 *
 * ```ts
 * import { plugins } from "@pairz/plugins";
 * import { readPlugin } from "@pairz/plugins/folder";
 *
 * const reviews = await readPlugin(new URL("./plugins/reviews/", import.meta.url));
 *
 * features: [models, chat, ...access, skills, routines, team, boards, plugins, defineFeature({
 *   name: "app",
 *   resources: { plugins: { reviews } },
 * })]
 * ```
 *
 * Its front end is `@pairz/plugins/web`; its shapes, and the check a
 * plugin's maker runs, `@pairz/plugins/contract`.
 */
export * from "./contract.ts";
export { plugins } from "./features/plugins/mod.ts";
