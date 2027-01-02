/**
 * Column actions: what happens when a card enters a workflow's column. A card
 * moved to "Checking" asks an agent to look at it; one that reaches "Done"
 * calls a tool, or runs another routine.
 *
 * Each action is a routine (Pairz's `routines`) of the workflow's space, that
 * starts when a card is made in the column or moved there: what it does,
 * where it posts, who it runs as, its runs, "Run now" and its limits are
 * routines' own. Moving a card within its column, or changing it there,
 * starts nothing. A column may have several, and those who may write in the
 * space set them up. This feature is what ties the two:
 *
 * - **The events that start them:** a card added, a card changed
 *   (`routineEvents`).
 * - **What uses a workflow** (`workflowUses`): each routine that starts at one of
 *   its columns, or that names one of its fields, so taking one off asks
 *   first and says which; and which columns start work, so an agent that
 *   reads the workflow knows.
 * - **A column that's gone:** its workflow deleted or archived, or the column
 *   taken off anyway, its routines pause and say why (the Processor
 *   `column.gone`), and turning one on again is refused (`gone`)
 *   until it's back or the routine starts on something else.
 *
 * Its front end is `columnActionsWeb` (`@pairz/work/web`): "When a card
 * enters" in each column's menu.
 *
 * ```ts
 * features: [models, chat, ...access, routines, workflows, columnActions]
 * ```
 */
import type { Feature } from "pairz";

export default { requires: ["workflows", "routines"] } satisfies Partial<Feature>;
