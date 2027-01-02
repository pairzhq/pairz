/**
 * The kinds of part a plugin may bring, in the order they're made: first
 * those the org may refuse (an integration), then those others name. A kind
 * the app hasn't what it takes for is off, and a plugin that needs it isn't
 * installed.
 */
import { agents } from "./kinds/agents.ts";
import { workflows } from "./kinds/workflows.ts";
import { integrations } from "./kinds/integrations.ts";
import type { PartKind } from "./kinds/kind.ts";
import { prices } from "./kinds/prices.ts";
import { routines } from "./kinds/routines.ts";
import { skills } from "./kinds/skills.ts";
import { uses } from "./kinds/uses.ts";

export const KINDS: readonly PartKind[] = [
  integrations,
  workflows,
  uses,
  skills,
  agents,
  routines,
  prices,
] as unknown as readonly PartKind[];
