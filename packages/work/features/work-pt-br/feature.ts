/**
 * Work's words in Brazilian Portuguese (boards', column actions' and documents', `boards.*`,
 * `columnActions.*` and `documents.*`:
 * the package's WORDS.md): a feature of the page's, after `boardsWeb` and `documentsWeb` and
 * after Pairz's `ptBR`, so an app's own feature after it still has the last word.
 *
 * ```ts
 * import { boardsWeb, documentsWeb, workPtBr } from "@pairz/work/web";
 * await web({ root, features: [ptBR, webShell, spacesWeb, boardsWeb, documentsWeb, workPtBr] });
 * ```
 */
import type { Feature } from "pairz";

export default {} satisfies Partial<Feature>;
