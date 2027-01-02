/**
 * `update_workflow`, for agents: a workflow's name, what it's for, and its cards' own fields, by
 * name: added, renamed, moved, given another type or other options, taken off, brought back. Its
 * columns are its people's. Taking off a field that something uses waits for the yes of whom it
 * works for.
 */
import { personOf } from "pairz";
import { ask, tool, type ToolContext, workIn } from "pairz/features/chat/contract";
import type { FieldType, Workflow } from "../../contract.ts";
import { fieldSaid, type GivenField, kept, onWorkflow } from "../../lib/workflow-fields.ts";
import { fold } from "../../lib/columns.ts";
import { onWorkflow as saidOn } from "../../lib/said.ts";
import { ELSEWHERE, type In, inSpace, workflowNamed } from "../../lib/tools.ts";

type FieldChange = {
  /**
   * The field's name now, or a new field's.
   * @minLength 1
   * @maxLength 60
   */
  name: string;
  /**
   * Its new name.
   * @minLength 1
   * @maxLength 60
   */
  rename?: string;
  /** What it holds: say it for a new field. */
  type?: FieldType;
  /** A card needs it filled in to leave the first column. */
  required?: boolean;
  /** A choice's options, by name: the whole list, in order. Cards keep one you take off. */
  options?: string[];
  /** Its place among the fields: 1 is first, and the first two show on the cards. */
  place?: number;
  /** Take it off the workflow. Cards keep their values: name it again to bring it back. */
  remove?: boolean;
};

/** The workflow's whole list of fields with one change made, and what it did; or why not. */
function changed(
  workflow: Workflow,
  fields: GivenField[],
  change: FieldChange,
): { fields: GivenField[]; said: string } | string {
  const now = fields.find((f) => fold(f.name) === fold(change.name));
  const off = (workflow.fields ?? []).find((f) =>
    f.removed && fold(f.name) === fold(change.name) && (!change.type || change.type === f.type)
  );
  if (change.remove) {
    if (!now) return `“${workflow.name}” has no field “${change.name}” to take off.`;
    return { fields: fields.filter((f) => f !== now), said: `took off ${now.name}` };
  }
  if (!now && !off && !change.type) {
    return `“${workflow.name}” has no field “${change.name}”. To add it, say its type: text, ` +
      "number, date, choice, checkbox or link.";
  }
  const next: GivenField = {
    ...(now ?? { ...(off ? { id: off.id } : {}), name: off?.name ?? change.name }),
    ...(change.rename ? { name: change.rename } : {}),
    ...(change.type ? { type: change.type } : {}),
    ...(change.required === undefined ? {} : { required: change.required }),
    // An option it has, by its name, is that one (changeFields): its cards' too.
    ...(change.options ? { options: change.options.map((name) => ({ name })) } : {}),
  };
  const others = fields.filter((f) => f !== now);
  const at = change.place ? change.place - 1 : now ? fields.indexOf(now) : others.length;
  return {
    fields: others.toSpliced(Math.max(0, at), 0, next),
    said: !now
      ? `${off ? "brought back" : "added"} ${next.name}`
      : change.rename && change.rename !== now.name
      ? `renamed ${now.name} to ${change.rename}`
      : `changed ${now.name}`,
  };
}

/** Whether the person it works for lets it take off what something uses (`uses` names it). */
async function allowed(ctx: ToolContext, workflow: Workflow, uses: string): Promise<true | string> {
  const person = personOf(ctx.actor);
  if (!person) return `${uses} Only a person can say to take it off anyway.`;
  return await ask(ctx, {
    owner: person,
    for: person,
    agent: ctx.agent,
    thread: ctx.thread,
    ...(ctx.in ? { in: ctx.in } : {}),
    work: "workflow",
    on: `workflow:${workflow._id}`,
    detail: `${workflow.name}: ${uses}`,
    text: "take off a field that's in use",
    covers: "take off fields in use",
    answers: ["once", "deny"],
    doing: "take off a field that's in use",
    question: `May I take it off “${workflow.name}” anyway?\n${uses}`,
  });
}

export default tool({
  code: true,
  offer: inSpace,
  description: "Change a workflow in this space (its first unless you name one): its name, what " +
    "it's for, or its cards' own fields: add one, rename it, change what it holds or its " +
    "options, move it, take it off or bring it back. Fields you don't name stay as they are. " +
    "What a card entering a column starts is set by people, on its board." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /** Its name or id. */
    workflow?: string;
    /**
     * Its new name.
     * @minLength 1
     * @maxLength 80
     */
    name?: string;
    /** What it's for, in a line or two; empty to clear. */
    description?: string | null;
    /** The fields to change, by name, one change each. */
    fields?: FieldChange[];
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const workflow = await workflowNamed(ctx, where.in, input.workflow);
    if (typeof workflow === "string") return workflow;
    const said: string[] = [];
    if (input.name?.trim() && input.name.trim() !== workflow.name) {
      said.push(`named it “${input.name.trim()}”`);
    }
    if (input.description !== undefined) {
      said.push(input.description ? "wrote what it's for" : "cleared what it's for");
    }
    let fields: GivenField[] = onWorkflow(workflow).map(({ id, name }) => ({ id, name }));
    for (const change of input.fields ?? []) {
      const made = changed(workflow, fields, change);
      if (typeof made === "string") return made;
      fields = made.fields;
      said.push(made.said);
    }
    if (!said.length) return `Nothing to change on “${workflow.name}”.`;
    const save = (confirm?: true) =>
      ctx.call<{ name: string; fields: Workflow["fields"] }>("workflow.update", {
        workflow: workflow._id,
        ...(input.name ? { name: input.name } : {}),
        ...(input.description === undefined ? {} : { description: input.description || null }),
        ...(input.fields?.length ? { fields } : {}),
        ...(confirm ? { confirm } : {}),
      });
    const done = await save().catch(async (error) => {
      const uses = (error as { detail?: { uses?: string } }).detail?.uses;
      if ((error as { code?: string }).code !== "in_use" || !uses) throw error;
      const yes = await allowed(ctx, workflow, uses);
      return yes === true ? await save(true) : yes;
    });
    if (typeof done === "string") return done;
    const now = kept(done.fields);
    return `${
      saidOn(`Changed a workflow: ${said.join(", ")}`, { ...workflow, name: done.name })
    }\n` +
      (now.length ? `Its fields: ${now.map(fieldSaid).join(", ")}.` : "It has no fields.");
  },
});
