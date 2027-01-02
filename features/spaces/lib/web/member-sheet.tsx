/**
 * Someone, opened from Members: a person's role in the org and in each space the reader sees
 * them in, an agent's in each, and what whoever may does about it: changes a role, takes them
 * out of a space or out of the org (saying who gets the spaces only they managed), makes an agent
 * the one that answers. The same sheet on the org's page and on a space's; to whoever may change
 * nothing, it says what there is.
 */
import { type ReactNode, useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  Field,
  Icon,
  IconButton,
  message,
  Notice,
  Select,
} from "../../../../hosts/web/mod.ts";
import { sayText } from "../../../../hosts/web/words.ts";
import { ORG_ROLES, orgRoleName } from "../../../web-shell/contract.ts";
import type { Seat } from "../who.ts";
import type { Listed, Where } from "./members.tsx";
import { AGENT_ROLES, listed, roleName, ROLES } from "./who.ts";
import { say } from "./words.ts";

/** Runs one change at a time, and keeps what went wrong to say it. */
function useActing() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const act = async (change: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await change();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, act };
}

export function MemberSheet(
  { one, all, where, close, removed }: {
    one: Listed;
    /** Everyone listed: who may take over their spaces. */
    all: Listed[];
    where: Where;
    close(): void;
    /** They're out of the org: what to say of it. */
    removed(said: string): void;
  },
): ReactNode {
  const { me, runs, owns, space, call } = where;
  const [leaving, setLeaving] = useState(false);
  const { busy, error, act } = useActing();
  const person = one.kind === "person";
  const agent = one.kind === "agent";
  const mine = person && one.id === me;
  // An admin changes everyone but owners; an owner, everyone; the last owner stays one.
  const changes = person && runs && !!one.role && (owns || one.role !== "owner") && !one.last;
  const seats = [...one.in].sort((a, b) =>
    Number(b.space === space?._id) - Number(a.space === space?._id)
  );
  const home = one.agent?.in ? where.spaces.find((s) => s._id === one.agent?.in) : undefined;
  if (leaving) {
    return <RemoveDialog {...{ one, all, where, close: () => setLeaving(false), removed }} />;
  }
  return (
    <Dialog
      open
      onClose={close}
      focus="dialog"
      className="seen-dialog member-sheet"
      title={mine ? say("youNamed", { name: one.name }) : one.name}
      description={agent
        ? `@${one.id}${one.agent?.description ? ` · ${sayText(one.agent.description)}` : ""}`
        : one.email}
      footer={
        <>
          {changes && !mine
            ? (
              <Button variant="ghost" icon="signout" onClick={() => setLeaving(true)}>
                {say("removeFromOrg")}
              </Button>
            )
            : null}
          {agent
            ? (
              <Button
                variant="ghost"
                icon={home?.can.includes("manage") ? "pencil" : "bot"}
                href={`/agent/${encodeURIComponent(one.id)}${
                  home?.can.includes("manage") ? "?edit=1" : ""
                }`}
              >
                {say(home?.can.includes("manage") ? "edit" : "view", { name: one.name })}
              </Button>
            )
            : null}
          <Button onClick={close}>{say("done")}</Button>
        </>
      }
    >
      <div className="member-body" aria-busy={busy || undefined}>
        {person && one.role
          ? (
            <Field label={say("inTheOrg")} hint={roleLets(one)}>
              {(control) =>
                changes
                  ? (
                    <Select
                      {...control}
                      value={one.role}
                      disabled={busy}
                      onChange={(event) => {
                        const role = event.target.value;
                        void act(() => call("org.role", { person: one.id, role }));
                      }}
                    >
                      {ORG_ROLES.filter((r) => owns || r.value !== "owner").map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </Select>
                  )
                  : <p id={control.id} className="member-fixed">{orgRoleName(one.role)}</p>}
            </Field>
          )
          : null}
        {seats.length
          ? (
            <section className="member-seats" aria-label={say("spacesGroup")}>
              <h3 className="space-section-title">{say("spacesGroup")}</h3>
              <ul>
                {seats.map((seat) => (
                  <SeatRow
                    key={seat.space}
                    {...{ one, seat, where, busy, mine }}
                    act={(change) => void act(change)}
                  />
                ))}
              </ul>
            </section>
          )
          : null}
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}

const roleLets = (one: Listed) =>
  one.last ? say("onlyOwner") : ORG_ROLES.find((r) => r.value === one.role)?.lets;

/** One space they're in: their role there, and, for who manages it, changing it and taking them out. */
function SeatRow(
  { one, seat, where, busy, mine, act }: {
    one: Listed;
    seat: Seat;
    where: Where;
    busy: boolean;
    mine: boolean;
    act(change: () => Promise<unknown>): void;
  },
): ReactNode {
  const { call } = where;
  const space = where.spaces.find((s) => s._id === seat.space);
  const called = space?.called ?? seat.space;
  const personal = space?.kind === "personal";
  const agent = one.kind === "agent";
  const member = { space: seat.space, member: { kind: one.kind, id: one.id } };
  // A Personal space is its person's: only its agents change.
  const manages = !!space?.can.includes("manage") && (agent || !personal);
  const roles = agent ? AGENT_ROLES : ROLES;
  const leaves = !seat.last && (manages || (mine && !personal));
  return (
    <li className="member-seat">
      <span className="member-seat-name">{called}</span>
      {manages && !seat.last
        ? (
          <Select
            size="sm"
            value={seat.role}
            disabled={busy}
            aria-label={say("roleOfIn", { name: one.name, space: called })}
            onChange={(event) => {
              const role = event.target.value;
              act(() => call("member.set", { ...member, role }));
            }}
          >
            {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            {roles.some((r) => r.value === seat.role)
              ? null
              : <option value={seat.role}>{roleName(seat.role)}</option>}
          </Select>
        )
        : personal
        ? null
        : <Badge variant="outline">{roleName(seat.role)}</Badge>}
      {leaves
        ? (
          <IconButton
            icon="close"
            size="sm"
            disabled={busy}
            label={mine
              ? say("leaveNamed", { name: called })
              : say("takeOutOf", { name: one.name, space: called })}
            onClick={() =>
              act(() =>
                mine ? call("space.leave", { space: seat.space }) : call("member.remove", member)
              )}
          />
        )
        : <span aria-hidden="true" />}
      {agent && manages && seat.role === "editor" && where.space?._id === seat.space &&
          where.responder !== one.id
        ? (
          <Button
            size="sm"
            variant="ghost"
            icon="chat"
            className="member-answer"
            disabled={busy}
            onClick={() => act(() => call("space.agent", { space: seat.space, agent: one.id }))}
          >
            {say("makeAnswer")}
          </Button>
        )
        : null}
    </li>
  );
}

/**
 * Taking someone out: what it means (their sessions end, they leave every
 * space; their Personal space stays, where admins reach it), and who gets
 * the shared spaces only they managed: you, or someone who stays.
 */
function RemoveDialog(
  { one, all, where, close, removed }: {
    one: Listed;
    all: Listed[];
    where: Where;
    close(): void;
    removed(said: string): void;
  },
): ReactNode {
  const { me, call, org = say("organization") } = where;
  // Who can take their spaces: anyone who stays, but guests.
  const heirs = all.filter((p) => p.kind === "person" && p.id !== one.id && p.role !== "guest");
  const [to, setTo] = useState(heirs.some((p) => p.id === me) ? me! : "");
  const { busy, error, act } = useActing();
  const { name } = one;
  const remove = () =>
    act(async () => {
      const { handed = [] } = await call<{ handed?: string[] }>("org.remove", {
        person: one.id,
        ...(to ? { to } : {}),
      });
      const spaces = handed.map((id) => where.spaces.find((s) => s._id === id)?.called ?? id);
      removed(
        spaces.length
          ? say("removedHanded", { count: spaces.length, who: name, org, spaces: listed(spaces) })
          : say("removedPlain", { who: name, org }),
      );
    });
  return (
    <Dialog
      open
      onClose={close}
      busy={busy}
      className="seen-dialog"
      title={say("removeTitle", { name, org })}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button variant="destructive" loading={busy} onClick={() => void remove()}>
            {say("removeNamed", { name })}
          </Button>
        </>
      }
    >
      <div className="org-remove">
        <ul className="org-remove-means">
          <li>
            <Icon name="signout" size={15} />
            <span>{say("removeMeansOut", { org })}</span>
          </li>
          <li>
            <Icon name="person" size={15} />
            <span>{say("removeMeansPersonal")}</span>
          </li>
        </ul>
        <Field label={say("heirLabel")} hint={say("heirHint")}>
          {(control) => (
            <Select
              {...control}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            >
              {heirs.some((p) => p.id === me) ? null : <option value="">{say("you")}</option>}
              {heirs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === me ? say("youNamed", { name: p.name }) : p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}
