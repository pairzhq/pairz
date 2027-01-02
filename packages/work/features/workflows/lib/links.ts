/**
 * What changing a card's own fields does, the cards it points to apart: those
 * are rows (`cardLink`), which its caller doesn't read, so what's given is
 * checked as the caller (each card pointed to, they see) and written by
 * `card.link`. A card field takes the cards it's to point to, each by its id,
 * or by the id of a link it has already: so one that points to a card they
 * can't see stays, unless they leave it out.
 */
import type { TransactionScope } from "pairz";
import type { Card, FieldValue, Workflow, WorkflowField } from "../contract.ts";
import { changeValues, type GivenValues, onWorkflow } from "./workflow-fields.ts";
import { invalid } from "./errors.ts";

/** What a card's fields are given, by id: a value, or the cards one points to; null clears it. */
export type GivenFields = Record<string, FieldValue | string[] | null>;

/** What each card field points to then, and which of it are cards its caller sees. */
export type LinksChange = { links: Record<string, string[]>; seen: string[] };

/** The change, checked: values to set and to clear, and the links. */
export async function changeCard(
  tx: Pick<TransactionScope, "db">,
  workflow: Workflow,
  given: GivenFields,
  card?: Pick<Card, "_id" | "fields">,
): Promise<ReturnType<typeof changeValues> & LinksChange> {
  const values: GivenValues = {};
  const links: Record<string, string[]> = {};
  const seen = new Set<string>();
  for (const [id, value] of Object.entries(given)) {
    const field = onWorkflow(workflow).find((f) => f.id === id);
    if (field?.type !== "card") {
      if (Array.isArray(value)) {
        throw invalid(`“${field?.name ?? id}” holds one value, not a list.`);
      }
      values[id] = value;
      continue;
    }
    links[id] = [...new Set([value ?? []].flat().map(String).filter(Boolean))];
    if (!field.many && links[id].length > 1) {
      throw invalid(`“${field.name}” points to one card, not ${links[id].length}.`);
    }
    for (const to of links[id]) {
      if (to === card?._id) throw invalid("A card can't point to itself.");
      if (await pointsTo(tx, field, to)) seen.add(to);
    }
  }
  return { ...changeValues(workflow, values, card?.fields), links, seen: [...seen] };
}

/** Whether `to` is a card its caller sees, and one the field may point to. */
async function pointsTo(
  tx: Pick<TransactionScope, "db">,
  field: WorkflowField,
  to: string,
): Promise<boolean> {
  const card = await tx.db.collection<Card>("card").findOne({ _id: to });
  const workflows = tx.db.collection<Workflow>("workflow");
  if (!card || !await workflows.findOne({ _id: card.workflow })) return false;
  if (!field.workflow || field.workflow === card.workflow) return true;
  const only = await workflows.findOne({ _id: field.workflow });
  throw invalid(
    `“${field.name}” points only to cards of ${only ? `“${only.name}”` : "another workflow"}.`,
  );
}
