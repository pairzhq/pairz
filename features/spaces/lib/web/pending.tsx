/**
 * Invitations not yet accepted, to a space or the org, for those who may take them back: each
 * email, the role it's for (and the space, where more than one is listed), who invited them and
 * when. Nothing waiting, nothing shows.
 */
import { type ReactNode, useState } from "react";
import { Badge, Button, Card, Icon, message, Time } from "../../../../hosts/web/mod.ts";
import type { Invitation } from "../../contract.ts";
import { roleName, whoOf } from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** One waiting: to whom, as what, who asked them when, and taking it back. */
export type Waiting = {
  id: string;
  email: string;
  role: string;
  note: ReactNode;
  takeBack(): Promise<unknown>;
};

/** A space's invitations, as they're listed; `where`: the space's name, where several are. */
export const waitingIn = (
  invitations: Invitation[],
  { me, call, names, where }: {
    me?: string;
    call: Call;
    /** People by name (`namesIn`): who invited them. */
    names: Record<string, string>;
    where?: (space: string) => string;
  },
): Waiting[] =>
  invitations.map((i) => {
    const by = whoOf(i.by, names);
    const time = <Time at={i.at} long />;
    return {
      id: i._id,
      email: i.email,
      role: where
        ? say("roleIn", { role: roleName(i.role), space: where(i.space) })
        : roleName(i.role),
      note: by.id === me
        ? say.nodes("invitedByYou", { time })
        : say.nodes("invitedBy", { by: by.name, time }),
      takeBack: () => call("invitation.decline", { invitation: i._id }),
    };
  });

export function Pending({ waiting }: { waiting: Waiting[] }): ReactNode {
  if (!waiting.length) return null;
  return (
    <section className="space-section" aria-label={say("invitedNotJoined")}>
      <h3 className="space-section-title">
        {say("invitedHeading")} <span className="space-count">{waiting.length}</span>
      </h3>
      <ul className="space-rows">
        {waiting.map((one) => <Row key={one.id} {...one} />)}
      </ul>
    </section>
  );
}

function Row({ email, role, note, takeBack }: Waiting) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Card as="li" padding="none" className="space-row space-row-invited">
      <span className="space-row-mark space-row-mail">
        <Icon name="mail" size={15} />
      </span>
      <div className="space-row-text">
        <p className="space-row-name">
          <span className="space-row-email">{email}</span>
          <Badge variant="outline">{role}</Badge>
        </p>
        <p className="space-row-what">{error ?? note}</p>
      </div>
      <div className="space-row-end">
        <Button
          size="sm"
          variant="ghost"
          loading={busy}
          aria-label={say("takeBackTo", { email })}
          onClick={async () => {
            setBusy(true);
            setError(undefined);
            try {
              await takeBack();
            } catch (e) {
              setError(message(e));
              setBusy(false);
            }
          }}
        >
          {say("takeBack")}
        </Button>
      </div>
    </Card>
  );
}
