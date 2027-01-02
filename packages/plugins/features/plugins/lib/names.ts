/**
 * Names a plugin gives its parts, filled in with the real ids once they're
 * made: `{{workflow.jobs}}`, `{{agent.checker}}` (what it's called by, `checker-2`
 * where the org had a Checker), `{{skill.triage}}` (its name there),
 * `{{routine.daily}}` and `{{agents}}`, all of its own agents: a list where it stands alone
 * (`{ "$in": "{{agents}}" }`), else said one after another. In `plugin.json`
 * every pair of braces is one of these; in a Markdown file others are the
 * file's own (a template's blanks) and stay as they are.
 */

/** What each part a plugin names is called, by the plugin's name for it. */
export type Names = {
  workflow: Record<string, string>;
  agent: Record<string, string>;
  skill: Record<string, string>;
  routine: Record<string, string>;
  /** Its own agents, those it brings and not those it uses; none until every one is made. */
  agents?: string[];
};

/** No names at all. */
export const NONE: Names = { workflow: {}, agent: {}, skill: {}, routine: {}, agents: undefined };

const BRACES = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** The names in a text, as they're written between the braces: `workflow.jobs`. */
export const namesIn = (text: string): string[] =>
  [...text.matchAll(BRACES)].map(([, name]) => name);

/**
 * Whether a name in braces is of a kind a plugin has, known or not: `agent.somebody`; or had, up
 * to rc.134 (`board.jobs`), so a file that still says it is told.
 */
export const isName = (name: string): boolean =>
  name === "agents" || /^(workflow|board|agent|skill|routine)\./.test(name);

/** What a name stands for, if it's known. */
export function named(names: Names, name: string): string | string[] | undefined {
  if (name === "agents") return names.agents;
  const [, kind, key] = /^(workflow|agent|skill|routine)\.(.+)$/.exec(name) ?? [];
  const known = kind ? names[kind as "workflow" | "agent" | "skill" | "routine"] : undefined;
  return known && Object.hasOwn(known, key) ? known[key] : undefined;
}

/** Every text in a value, however deep, with its path there (`.where["doc.workflow"]`). */
export function texts(value: unknown, at = ""): { at: string; text: string }[] {
  if (typeof value === "string") return [{ at, text: value }];
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((one, i) => texts(one, `${at}[${i}]`));
  return Object.entries(value).flatMap(([key, one]) =>
    texts(one, /^\w+$/.test(key) ? `${at}.${key}` : `${at}[${JSON.stringify(key)}]`)
  );
}

/** A copy of a value with the names it holds filled in; one nobody knows stays as it's written. */
export function filled<T>(value: T, names: Names): T {
  if (typeof value === "string") {
    const [, alone] = /^\{\{\s*([^{}]*?)\s*\}\}$/.exec(value) ?? [];
    const one = alone === undefined ? undefined : named(names, alone);
    if (one !== undefined) return one as T;
    return value.replace(
      BRACES,
      (written, name) => [named(names, name) ?? written].flat().join(", "),
    ) as T;
  }
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((one) => filled(one, names)) as T;
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => [key, filled(one, names)]),
  ) as T;
}
