/**
 * Work (`@pairz/work`): kanban boards and shared Markdown documents, in a
 * space, for people and agents. `boards` (a board's columns and cards, and
 * the tools agents move them with) and `documents` (Markdown with versions,
 * merged when two edit at once, and who has one open), each a feature of its
 * own beside Pairz's `chat` and `spaces`, which they require:
 *
 * ```ts
 * import { boards, documents } from "@pairz/work";
 *
 * const runtime = await createRuntime({ store, features: [models, chat, ...access, boards, documents, app] });
 * ```
 *
 * Their web front ends are `@pairz/work/web`; their shapes,
 * `@pairz/work/contract`. Each is generated in its folder
 * (`features/<name>/mod.ts`, by `pairz gen --package`).
 */
export * from "./contract.ts";
export { boards } from "./features/boards/mod.ts";
export { documents } from "./features/documents/mod.ts";
