/**
 * How workflows' tools answer, and how those answers read back. An answer's
 * first line says what happened ("Moved “Ship pricing page” [c1] from To do
 * to Doing") and names the workflow with its link (“Launch plan”
 * (/workflow/<id>)), so an agent links it when it tells people; a card's id is
 * in brackets, for the next call. A conversation shows each call by its
 * tool's View (views/web/step.tsx), which reads the same answer back:
 * what happened, the workflows it names, the card. Pure.
 */
import { workflowPath } from "../contract.ts";

/** A workflow as answers name it: in quotes, with its link. */
export const named = (workflow: { _id: string; name: string }) =>
  `“${workflow.name}” (${workflowPath(workflow._id)})`;

/** What happened to a card, then where: `<head> — on “Workflow” (/workflow/<id>).` */
export const onWorkflow = (head: string, workflow: { _id: string; name: string }) =>
  `${head} — on ${named(workflow)}.`;

/** A card as answers name it: in quotes, with its id. */
export const cardNamed = (card: { _id: string; title: string }) => `“${card.title}” [${card._id}]`;

/** An answer, read back: whether it did something, what, and the workflows and card it names. */
export type Heard = {
  /** Whether it names a workflow: answers that failed don't. */
  ok: boolean;
  /** Its first line, without the workflow's link and the card's id: what happened. */
  head: string;
  workflows: { name: string; id: string }[];
  card?: string;
};

// An answer from before workflows had their name links a board's address (`/board/<id>`).
const WORKFLOW = /“([^”\n]*)” \(\/(?:workflow|board)\/([A-Za-z0-9_-]+)\)/g;

export function heard(output: string | undefined): Heard {
  const text = (output ?? "").trim();
  const first = text.split("\n")[0] ?? "";
  const workflows = [...text.matchAll(WORKFLOW)].map((m) => ({ name: m[1], id: m[2] }))
    .filter((b, i, all) => all.findIndex((o) => o.id === b.id) === i);
  const card = /\[([A-Za-z0-9_-]+)\]/.exec(first)?.[1];
  const head = first
    .replace(/ — on “[^”\n]*” \(\/(?:workflow|board)\/[A-Za-z0-9_-]+\)\.?$/, "")
    .replace(/ \[[A-Za-z0-9_-]+\]/g, "")
    .replace(/\.$/, "")
    .trim();
  return { ok: workflows.length > 0, head, workflows, ...(card ? { card } : {}) };
}
