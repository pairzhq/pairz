/**
 * Inviting people by email, with a role: one address, or several at once (commas or spaces
 * between them). They join once they accept, signed in with that email. It's for a space
 * (`inviteToSpace`: `invitation.send`, in its Members tab and its invite dialog) or the org
 * (`inviteToOrg`: `org.invite`, on the org's page); what it says after never tells whether an
 * address has an account here, and it's ready for the next.
 */
import { type ReactNode, useId, useState } from "react";
import { Button, Icon, Input, message, Select } from "../../../../hosts/web/mod.ts";
import { ORG_ROLES } from "../../../web-shell/contract.ts";
import { addressesOf, EMAIL, invitedNote, listed, ROLES } from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What people are invited to: the roles they may join with, and how each is invited. */
export type Inviting = {
  roles: readonly { value: string; label: string; lets: string }[];
  /** The role to start from. */
  role: string;
  send(email: string, role: string): Promise<unknown>;
  /** What's said of those invited. */
  said(emails: string[]): string;
};

export const inviteToSpace = (space: string, call: Call): Inviting => ({
  roles: ROLES,
  role: "editor",
  send: (email, role) => call("invitation.send", { space, email, role }),
  said: invitedNote,
});

/** Owners are made later, of someone who's in it. */
export const inviteToOrg = (org: string, call: Call, sent: () => void): Inviting => ({
  roles: ORG_ROLES.filter((r) => r.value !== "owner"),
  role: "member",
  send: (email, role) => call("org.invite", { email, role }).then(sent),
  said: (emails) => say("orgInvited", { count: emails.length, emails: listed(emails), org }),
});

export function InviteForm(
  { to, compact, autoFocus }: { to: Inviting; compact?: boolean; autoFocus?: boolean },
): ReactNode {
  const [typed, setTyped] = useState("");
  const [role, setRole] = useState(to.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const id = useId();
  const emails = addressesOf(typed);
  const ready = emails.length > 0 && emails.every((e) => EMAIL.test(e));
  const lets = to.roles.find((r) => r.value === role)?.lets ?? "";
  const size = compact ? "sm" : "md";
  return (
    <form
      className={`space-invite${compact ? " space-invite-compact" : ""}`}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError(undefined);
        const sent: string[] = [];
        try {
          for (const email of emails) {
            await to.send(email, role);
            sent.push(email);
          }
          setTyped("");
        } catch (e) {
          // Those sent are sent: what's left stays typed, to fix.
          setTyped(emails.filter((e) => !sent.includes(e)).join(", "));
          setError(message(e));
        } finally {
          setDone(sent.length ? to.said(sent) : undefined);
          setBusy(false);
        }
      }}
    >
      <div className="space-invite-row">
        <label className="pairz-sr" htmlFor={`${id}-email`}>{say("theirEmail")}</label>
        <Input
          id={`${id}-email`}
          type="text"
          inputMode="email"
          icon="mail"
          size={size}
          value={typed}
          maxLength={2000}
          placeholder={say("emailPlaceholder")}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={autoFocus}
          invalid={!!error}
          aria-describedby={`${id}-note`}
          onChange={(event) => {
            setTyped(event.target.value);
            setDone(undefined);
            setError(undefined);
          }}
        />
        <label className="pairz-sr" htmlFor={`${id}-role`}>{say("theirRole")}</label>
        <Select
          id={`${id}-role`}
          size={size}
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          {to.roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        <Button
          type="submit"
          variant="primary"
          size={size}
          icon="invite"
          loading={busy}
          disabled={!ready}
        >
          {say("invite")}
        </Button>
      </div>
      <p id={`${id}-note`} className="space-invite-note" aria-live="polite">
        {error
          ? <span className="space-invite-error" role="alert">{error}</span>
          : done
          ? (
            <span className="space-invite-done">
              <Icon name="check" size={14} />
              {done}
            </span>
          )
          : (
            <span>
              {emails.length > 1
                ? say("inviteHintMany", { lets, count: emails.length })
                : say("inviteHint", { lets })}
            </span>
          )}
      </p>
    </form>
  );
}
