/**
 * Work's front ends, for the browser (`@pairz/work/web`): boards' (a space's Board tab, a
 * board's page, cards) and documents' (a space's Documents tab, the editor, history). Add them
 * beside the web shell's:
 *
 * ```ts
 * import { boardsWeb, documentsWeb } from "@pairz/work/web";
 *
 * await web({ features: [webShell, chatWeb, spacesWeb, boardsWeb, documentsWeb], root });
 * ```
 *
 * In Portuguese, `workPtBr` after them says their words (features/work-pt-br).
 *
 * Each is generated in its feature's folder (`features/<name>/web.ts`, by `pairz gen --package`).
 */
export { boardsWeb } from "./features/boards/web.ts";
export { documentsWeb } from "./features/documents/web.ts";
export { workPtBr } from "./features/work-pt-br/mod.ts";
