/**
 * Deleting a routine, once it's been said what that means: it stops
 * running, its runs go, and the chats it posted in stay.
 */
import type { ReactNode } from "react";
import { ConfirmDialog } from "../../../../hosts/web/mod.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export function DeleteRoutine(
  { open, onClose, routine, name, call, deleted }: {
    open: boolean;
    onClose(): void;
    routine: string;
    name: string;
    call: Call;
    /** Gone: where to go. */
    deleted?(): void;
  },
): ReactNode {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={`Delete “${name}”?`}
      confirmLabel="Delete routine"
      icon="trash"
      danger
      onConfirm={async () => {
        await call("routine.delete", { routine });
        deleted?.();
      }}
    >
      <ul className="routine-delete-means">
        <li>
          <b>It stops running</b>, and its record of runs goes with it.
        </li>
        <li>
          <b>The chats it posted in stay,</b>{" "}
          with what the agent answered. To stop it for a while instead, pause it.
        </li>
      </ul>
    </ConfirmDialog>
  );
}
