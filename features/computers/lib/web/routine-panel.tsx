/**
 * What a routine's agent may do on its own (kind `computer.routine`, on its
 * page, given the routine): for each computer of the spaces it runs in that the viewer
 * answers for, whether it may run commands, start jobs and change files when
 * this routine runs (`computer.allowOrigin`), so a run nobody watches doesn't
 * stop to ask. Over it, what this routine's runs wait on the viewer for, with
 * the way to their chats. A change to what the routine does ends these yeses:
 * then it says so, and they can be given again at once. Those who answer for
 * nothing here see nothing, but its maker, who's told who does. One with no
 * agent (it calls a tool itself, or runs another routine) has none to let: it
 * shows what waits, and its tool is let from there.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Button, Card, Checkbox, Icon, message, Notice } from "../../../../hosts/web/mod.ts";
import { agentsShown, originKey } from "../../../chat/contract.ts";
import type { Routine } from "../../../routines/contract.ts";
import { ALL, nameOf, namesIn, sees, spacesOn } from "../../../spaces/contract.ts";
import type { Approval, Grant } from "../../../chat/contract.ts";
import type { Desk } from "../../collections/desk.ts";
import { answererOf } from "../where.ts";
import { asked } from "./asked.ts";
import STYLE from "./style.css.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;
type Work = "terminal" | "jobs" | "writes";

/** A computer's kinds of ask; a routine's run may wait on others too (a share). */
const COMPUTER = new Set(["terminal", "jobs", "writes", "publish", "destroy"]);

const WORK: { work: Work; label: string }[] = [
  { work: "terminal", label: "Run commands" },
  { work: "jobs", label: "Start jobs" },
  { work: "writes", label: "Change files" },
];

const threadPath = (a: Approval) =>
  `/thread/${encodeURIComponent(a.thread)}${a.in ? `?in=${encodeURIComponent(a.in)}` : ""}`;

export const routinePanelView = (item: Routine, ctx: ViewContext<ReactNode>): ReactNode => {
  const key = originKey({ kind: "routine", id: item._id });
  // The computers of each space it runs in.
  const seen = [item.in].flat();
  const found = (seen.includes(ALL) ? [ALL] : spacesOn(seen)).map((place) =>
    ctx.db.collection("desk").query<Desk[]>("here", { in: place }).value
  );
  const desks = found.every((some) => !!some)
    ? found.flatMap((some) => some!).filter((d) => sees(seen, d.in))
    : undefined;
  // What it lets on computers (a yes to share somewhere for it is another kind of ask's).
  const grants = ctx.db.collection("grant").query<Grant[]>("forOrigin", { origin: key }).value
    ?.filter((g) => WORK.some((w) => w.work === g.work));
  const pending = ctx.db.collection("approval").query<Approval[]>("pending", {}).value;
  const me = ctx.viewer?.name;
  const owners = (desks ?? []).map((d) => d.owner);
  const names = namesIn(ctx, [...owners]);
  const waiting = (pending ?? []).filter((a) => a.origin && originKey(a.origin) === key);
  const own = item.agent;
  const agents = agentsShown(ctx, [...own ? [own] : [], ...waiting.map((a) => a.agent)]);
  if (!desks || !grants || !pending || !agents) return null;
  // What a routine's own tool asks, it asks by the routine's key.
  const named = (agent: string) => agent === key ? item.name : agents[agent]?.name || agent;
  // Whom a computer's asks go to, when this routine runs: its maker, unless its owner keeps that.
  const answers = (d: Desk) => answererOf(d, item.by);
  const mine = own ? desks.filter((d) => answers(d) === me) : [];
  const others = own && item.by === me ? desks.filter((d) => answers(d) !== me) : [];
  if (!mine.length && !others.length && !waiting.length) return null;
  return (
    <>
      <style href="computers-web" precedence="pairz">{STYLE}</style>
      <Allowed
        routine={item}
        agent={own ?? key}
        desks={mine}
        others={others.map((d) => ({
          id: d._id,
          computer: d.name ?? d.computer,
          answers: nameOf(answers(d), names),
        }))}
        grants={grants}
        waiting={waiting}
        named={named}
        call={ctx.call}
      />
    </>
  );
};

function Allowed(
  { routine: r, agent: own, desks, others, grants, waiting, named, call }: {
    routine: Routine;
    /** Its agent, or its own key when it has none. */
    agent: string;
    desks: Desk[];
    others: { id: string; computer: string; answers: string }[];
    grants: Grant[];
    waiting: Approval[];
    named(agent: string): string;
    call: Call;
  },
): ReactNode {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const rev = r.rev ?? 0;
  const now = grants.filter((g) => g.rev === rev);
  const old = grants.filter((g) => g.rev !== rev);
  const has = (desk: string, agent: string, work: Work) =>
    now.some((g) => g.on === desk && g.agent === agent && g.work === work);
  // Its own agent on each computer, and any other it has let (an agent its agent asked).
  const rows = [
    ...desks.map((d) => ({ desk: d, agent: own })),
    ...desks.flatMap((d) =>
      [...new Set(now.filter((g) => g.on === d._id && g.agent !== own).map((g) => g.agent))]
        .map((agent) => ({ desk: d, agent }))
    ),
  ];
  const set = async (work: string, input: Record<string, unknown>[]) => {
    setBusy(work);
    setError(undefined);
    try {
      for (const one of input) {
        await call("computer.allowOrigin", { kind: "routine", id: r._id, ...one });
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <div className="routine-allowed-wrap">
      {waiting.map((a) => {
        // A computer's ask, as its card says it; another kind's, in its own words.
        const { wants, what } = COMPUTER.has(a.work)
          ? asked(a)
          : { wants: "wants to", what: a.text || a.detail };
        return (
          <Notice
            key={a._id}
            tone="warning"
            title={`A run is waiting on your OK`}
            action={<Button size="sm" icon="chat" href={threadPath(a)}>Answer in its chat</Button>}
          >
            {named(a.agent)} {wants} <code className="routine-allowed-what">{what}</code>
          </Notice>
        );
      })}
      {old.length
        ? (
          <Notice
            tone="warning"
            title="Your OK ended when this routine changed"
            action={
              <Button
                size="sm"
                icon="check"
                loading={busy === "again"}
                onClick={() =>
                  void set(
                    "again",
                    old.map((g) => ({ desk: g.on, agent: g.agent, work: g.work, allow: true })),
                  )}
              >
                Allow again
              </Button>
            }
          >
            What it asks, or whom, isn't what you said yes to. Until you allow it again, runs stop
            and ask.
          </Notice>
        )
        : null}
      {rows.length || others.length
        ? (
          <Card as="section" className="routine-allowed" aria-labelledby={`allowed-${r._id}`}>
            <h2 id={`allowed-${r._id}`}>
              <Icon name="lock" size={16} /> What it can do without asking
            </h2>
            <p className="routine-allowed-note">
              Runs happen when nobody's watching. What's left unticked stops the run until someone
              answers in its chat. What's ticked runs unchecked, so tick only what you'd trust it
              with. Publishing an app always asks.
            </p>
            {rows.map(({ desk, agent }) => (
              <fieldset key={`${desk._id}:${agent}`} className="routine-allowed-row">
                <legend>
                  {desk.name ?? desk.computer}
                  {agent === own ? null : <small>{named(agent)}</small>}
                </legend>
                <div className="routine-allowed-work">
                  {WORK.filter(({ work }) =>
                    !desk.approve || desk.approve.includes(work)
                  ).map((
                    { work, label },
                  ) => (
                    <Checkbox
                      key={work}
                      label={label}
                      checked={has(desk._id, agent, work)}
                      disabled={!!busy}
                      onChange={(event) =>
                        void set(`${desk._id}:${agent}:${work}`, [{
                          desk: desk._id,
                          agent,
                          work,
                          allow: event.target.checked,
                        }])}
                    />
                  ))}
                </div>
              </fieldset>
            ))}
            {others.map((o) => (
              <p key={o.id} className="routine-allowed-note">
                On {o.computer}, {o.answers} answers: they'll be asked when a run gets there.
              </p>
            ))}
            {error ? <p role="alert" className="ask-error">{error}</p> : null}
          </Card>
        )
        : null}
    </div>
  );
}
