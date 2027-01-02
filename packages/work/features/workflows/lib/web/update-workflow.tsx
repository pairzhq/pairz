/**
 * Changing a workflow from its page: `workflow.update`, which asks first when
 * something uses the column or the field that would go (`in_use`): what
 * uses it, by name, then "Take it off", or keep it.
 */
import type { ReactNode } from "react";
import { message, useConfirm } from "pairz/web";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What a refusal says uses it, when that's why it was refused. */
const usesIn = (error: unknown): string | undefined => {
  const refused = error as { code?: string; detail?: { uses?: string } } | null;
  return refused?.code === "in_use" ? refused.detail?.uses ?? message(error) : undefined;
};

/**
 * `dialog`, drawn once where it's used, and `update`: true once the workflow is
 * changed, false when they kept what's in use. Any other refusal is thrown.
 */
export function useWorkflowUpdate(
  workflow: string,
  call: Call,
): [dialog: ReactNode, update: (change: Record<string, unknown>) => Promise<boolean>] {
  const [dialog, confirm] = useConfirm();
  const update = async (change: Record<string, unknown>) => {
    try {
      await call("workflow.update", { workflow, ...change });
      return true;
    } catch (error) {
      const uses = usesIn(error);
      if (!uses) throw error;
      return await confirm({
        title: say("inUse"),
        message: uses,
        danger: true,
        confirmLabel: say("inUseConfirm"),
        cancelLabel: say("inUseKeep"),
        onConfirm: () => call("workflow.update", { workflow, ...change, confirm: true }),
      });
    }
  };
  return [dialog, update];
}
