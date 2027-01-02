/**
 * Work's words in Brazilian Portuguese (workflows', column actions' and documents', `workflows.*`,
 * `columnActions.*` and `documents.*`:
 * the package's WORDS.md): a feature of the page's, after `workflowsWeb` and `documentsWeb` and
 * after Pairz's `ptBR`, so an app's own feature after it still has the last word.
 *
 * ```ts
 * import { workflowsWeb, documentsWeb, workPtBr } from "@pairz/work/web";
 * await web({ root, features: [ptBR, webShell, spacesWeb, workflowsWeb, documentsWeb, workPtBr] });
 * ```
 */
import type { Feature } from "pairz";

export default {} satisfies Partial<Feature>;
