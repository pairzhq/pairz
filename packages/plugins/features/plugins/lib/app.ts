/**
 * What an app has, as a plugin is checked against it: read from its
 * features' declarations (`runtime.describe()`), so a plugin's checked the
 * same in an app's tests, before a release, and as someone installs it.
 */
import type { Description } from "pairz";
import { agentsOf, SEND, toolsOf } from "pairz/features/chat/contract";

export type App = {
  /** Its Actions, each with its input's JSON Schema. */
  actions: Record<string, { input?: unknown }>;
  /** Its collections, each with its document's. */
  collections: Record<string, { schema: unknown }>;
  events: readonly string[];
  /** Those of its events that may start a routine (the `routineEvents` resource). */
  starts: readonly string[];
  /** The tools agents may be given, and the agents the app declares, by name. */
  tools: readonly string[];
  agents: readonly string[];
  /** Those of its tools that no agent from outside may have. */
  kept: readonly string[];
};

export const appOf = (described: Description): App => ({
  actions: described.actions,
  collections: described.collections,
  events: described.events,
  starts: Object.entries(described.resources.routineEvents ?? {}).flatMap(([type, said]) =>
    said ? [type] : []
  ),
  tools: [...Object.keys(toolsOf(described)), SEND],
  agents: Object.keys(agentsOf(described)),
  kept: Object.entries(toolsOf(described)).flatMap(([name, tool]) =>
    tool.outside === false ? [name] : []
  ),
});
