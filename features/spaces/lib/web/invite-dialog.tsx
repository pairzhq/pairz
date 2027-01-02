/**
 * The dialog that adds to a space, for those who manage it: the space's
 * invite surface (`space.invite`), read only while it's open, the same one
 * the command palette shows, opened from the header's Invite. And the one
 * that adds an agent alone, to a space or to all of them (Members' "Add an
 * agent").
 */
import type { ReactNode } from "react";
import { Button, Dialog, LazyView, Skeleton } from "../../../../hosts/web/mod.ts";
import type { Space } from "../../contract.ts";
import { spaceName } from "./who.ts";
import { say } from "./words.ts";

/** What the dialog says it's for: its title, and what joining means. */
export const inviteTitle = (name: string) => say("inviteTitle", { name });
export const inviteAbout = () => say("inviteAbout");

/** The same, opened to add an agent. */
export const addAgentTitle = (name: string) => say("addAgentTitle", { name });
export const addAgentAbout = () => say("addAgentAbout");

export function InviteDialog(
  { open, onClose, space }: {
    open: boolean;
    onClose(): void;
    space: Pick<Space, "_id" | "name" | "kind">;
  },
): ReactNode {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={inviteTitle(spaceName(space))}
      description={inviteAbout()}
      footer={<Button onClick={onClose}>{say("done")}</Button>}
    >
      {open
        ? (
          <LazyView
            kind="space.invite"
            item={{ _id: space._id }}
            hints={{ in: space._id }}
            fallback={<Skeleton height={40} radius="lg" />}
          />
        )
        : null}
    </Dialog>
  );
}

export function AddAgent(
  { view, open, onClose, place, name }: {
    /** The View that adds one (`spaceInvite`'s). */
    view: string;
    open: boolean;
    onClose(): void;
    /** A space's id, or `*`, all of them. */
    place: string;
    name: string;
  },
): ReactNode {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={addAgentTitle(name)}
      description={addAgentAbout()}
      footer={<Button onClick={onClose}>{say("done")}</Button>}
    >
      {open
        ? (
          <LazyView
            kind={view}
            item={{ _id: place }}
            hints={{ in: place }}
            fallback={<Skeleton height={160} radius="lg" />}
          />
        )
        : null}
    </Dialog>
  );
}
