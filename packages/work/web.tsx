/**
 * Work's front ends, for the browser (`@pairz/work/web`): boards' (a space's Board tab, a
 * board's page, cards), documents' (a space's Documents tab, the editor, history) and column
 * actions' ("When a card enters", in a column's menu; it needs Pairz's `routinesWeb`). Add them
 * beside the web shell's:
 *
 * ```ts
 * import { boardsWeb, columnActionsWeb, documentsWeb } from "@pairz/work/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, routinesWeb, boardsWeb, columnActionsWeb, documentsWeb], root });
 * ```
 *
 * In Portuguese, `workPtBr` after them says their words (features/work-pt-br).
 *
 * Each is generated in its feature's folder (`features/<name>/web.ts`, by `pairz gen --package`).
 */
export { boardsWeb } from "./features/boards/web.ts";
export { columnActionsWeb } from "./features/column-actions/web.ts";
export { documentsWeb } from "./features/documents/web.ts";
export { workPtBr } from "./features/work-pt-br/mod.ts";
