/**
 * Deleting a skill, once it's been said what that means: agents no longer
 * see it, the conversations that read it keep what they
 * read, and it can't be brought back.
 */
import type { ReactNode } from "react";
import { ConfirmDialog } from "../../../../hosts/web/mod.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export function DeleteSkill(
  { open, onClose, skill, name, call, deleted }: {
    open: boolean;
    onClose(): void;
    skill: string;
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
      title={`Delete ${name}?`}
      confirmLabel="Delete skill"
      icon="trash"
      danger
      onConfirm={async () => {
        await call("skill.delete", { skill });
        deleted?.();
      }}
    >
      <ul className="skill-delete-means">
        <li>
          <b>Agents no longer see it</b>, wherever they did, nor its files.
        </li>
        <li>
          <b>Chats that used it stay as they are,</b> with what agents read then.
        </li>
        <li>
          <b>It can't be brought back.</b> Download its SKILL.md first to keep a copy.
        </li>
      </ul>
    </ConfirmDialog>
  );
}
