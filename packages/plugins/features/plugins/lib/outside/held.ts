/**
 * What a plugin from outside may not be, whatever its files say, asked again
 * as it's installed or updated: one with prices, or with anything that would
 * act as the person installing it (routines), bring the app's own agents, or
 * reach tools nobody named. An import never writes these, so a plugin that
 * has one was changed after.
 */
import type { App } from "../app.ts";
import type { Plugin, Problem } from "../plugin.ts";

/** What's wrong with one, if it's from outside. */
export function held(plugin: Plugin, app: Pick<App, "kept">): Problem[] {
  if (!plugin.outside) return [];
  const { manifest, agents } = plugin;
  const at = "plugin.json: ";
  return [
    ...(manifest.prices === undefined
      ? []
      : [{ at: `${at}prices`, message: "a plugin from outside has no prices" }]),
    ...(["workflows", "routines", "uses"] as const).filter((part) => manifest[part] !== undefined)
      .map((part) => ({ at: `${at}${part}`, message: `a plugin from outside brings no ${part}` })),
    ...(manifest.where?.includes("org")
      ? [{ at: `${at}where`, message: "a plugin from outside is for one space" }]
      : []),
    ...(manifest.integrations ?? []).flatMap(({ tools }, i) =>
      tools?.includes("*")
        ? [{ at: `${at}integrations[${i}].tools`, message: "each tool is approved by its name" }]
        : []
    ),
    ...Object.entries(agents).flatMap(([key, { tools = [], model }]) => [
      ...tools.filter((tool) => app.kept.includes(tool)).map((tool) => ({
        at: `agents/${key}.md`,
        message: `an agent from outside can't have "${tool}"`,
      })),
      ...(model ? [{ at: `agents/${key}.md`, message: "its model is the app's to choose" }] : []),
    ]),
  ];
}
