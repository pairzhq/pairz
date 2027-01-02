/**
 * Work (`@pairz/work`): workflows, each shown as a board, and shared Markdown
 * documents, in a space, for people and agents. `workflows` (the columns cards
 * go through, and the tools agents move them with) and `documents` (Markdown with versions,
 * merged when two edit at once, and who has one open), each a feature of its
 * own beside Pairz's `chat` and `spaces`, which they require. With Pairz's
 * `routines`, `columnActions` has a workflow's column start work when a card
 * enters it:
 *
 * ```ts
 * import { workflows, columnActions, documents } from "@pairz/work";
 *
 * const runtime = await createRuntime({ store, features: [models, chat, ...access, routines, workflows, columnActions, documents, app] });
 * ```
 *
 * Their web front ends are `@pairz/work/web`; their shapes,
 * `@pairz/work/contract`. Each is generated in its folder
 * (`features/<name>/mod.ts`, by `pairz gen --package`).
 */
export * from "./contract.ts";
export { workflows } from "./features/workflows/mod.ts";
export { columnActions } from "./features/column-actions/mod.ts";
export { documents } from "./features/documents/mod.ts";
