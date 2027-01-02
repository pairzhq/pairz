/**
 * The ids a workflow gives its columns and fields, made from their names: a
 * plugin's prices and routines name them (`"doc.column": "in-review"`,
 * `$doc.fields.pages`) before the workflow is there. Made as `workflow.create`
 * makes them, which examples/plugins/plugins.test.ts holds this to.
 */

/** An id for each name, in order: `In review` is `in-review`; a second one, `in-review-2`. */
export function idsOf(names: readonly string[], otherwise: "column" | "field"): string[] {
  const ids: string[] = otherwise === "field" ? ["constructor"] : [];
  const first = ids.length;
  for (const name of names) {
    const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[\s_-]+/g, " ").replace(/[^a-z0-9 ]+/g, "").trim().replace(/ +/g, "-")
      .slice(0, 24) || otherwise;
    let id = base;
    for (let n = 2; ids.includes(id); n++) id = `${base}-${n}`;
    ids.push(id);
  }
  return ids.slice(first);
}

/** A key made from a name, for a routine that gives none: `Read it` is `read-it`. */
export const keyFrom = (name: string): string => idsOf([name], "column")[0];
