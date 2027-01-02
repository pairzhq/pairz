/**
 * A message refused because it named agents that don't answer in its space
 * (kind `space.not-here`, chat's `refusals` resource for `not_here`): shown
 * over where you type, nothing sent, what was typed still there. Hints:
 * `{ in, names, text, message, resend, dismiss }`. Of the names, the agents
 * the person meets that don't answer there (chat's `thread.agents`): who,
 * and where. Those who manage the space have them work there too
 * (`seen.set`), where that's theirs to say, and the message goes as it was
 * typed (`resend`); anyone else is told to ask someone who manages it. Names
 * that aren't such agents leave the refusal's own words.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Avatar, Button, message, Notice } from "../../../../hosts/web/mod.ts";
import type { Reached } from "../../contract.ts";
import { joining, type Seen } from "../seen.ts";
import STYLE from "./style.css.ts";
import { listed, type Roster, spaceName } from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** An agent named, as it shows, and where it works. */
type Named = { id: string; name: string; icon?: string; seen: Seen };

export const notHereView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = typeof ctx.hints.in === "string" ? ctx.hints.in : "";
  const names = Array.isArray(ctx.hints.names) ? ctx.hints.names as string[] : [];
  const said = typeof ctx.hints.message === "string" ? ctx.hints.message : "";
  const resend = ctx.hints.resend as (() => Promise<void>) | undefined;
  const dismiss = ctx.hints.dismiss as (() => void) | undefined;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  // What the names are: those the person meets that are agents, and who answers there.
  const team = id && names.length
    ? ctx.db.collection("thread").query<Roster>("agents", { in: id, names }).value
    : undefined;
  if (!spaces || (id && names.length && !team)) return null;
  const space = spaces.find((s) => s._id === id);
  const away = names.flatMap((name): Named[] => {
    const agent = team?.agents[name];
    if (!agent || team?.here.includes(name)) return [];
    return [{
      id: name,
      name: agent.name || name,
      ...(agent.icon ? { icon: agent.icon } : {}),
      seen: agent.in ?? [],
    }];
  });
  return (
    <>
      <style href="spaces-web" precedence="pairz">{STYLE}</style>
      {away.length && space
        ? (
          <NotHere
            away={away}
            space={space}
            call={ctx.call}
            resend={resend}
            dismiss={dismiss}
          />
        )
        : (
          <Notice
            tone="warning"
            role="alert"
            className="space-not-here"
            action={dismiss
              ? <Button size="sm" variant="ghost" onClick={dismiss}>{say("ok")}</Button>
              : null}
          >
            {said || say("nothingSent")}
          </Notice>
        )}
    </>
  );
};

function NotHere(
  { away, space, call, resend, dismiss }: {
    away: Named[];
    space: Reached;
    call: Call;
    resend?(): Promise<void>;
    dismiss?(): void;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const who = listed(away.map((a) => a.name));
  const where = spaceName(space);
  const manage = space.can.includes("manage") && !space.archived;
  const add = async () => {
    setBusy(true);
    setError(undefined);
    try {
      for (const a of away) {
        await call("seen.set", { on: "agent", id: a.id, in: joining(a.seen, space._id) });
      }
      await resend?.();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Notice
      tone="info"
      icon={false}
      role="status"
      className="space-not-here"
      title={
        <span className="space-not-here-title">
          <span className="space-not-here-faces" aria-hidden="true">
            {away.slice(0, 3).map((a) => (
              <Avatar key={a.id} name={a.name} kind="agent" icon={a.icon} size={22} />
            ))}
          </span>
          {say("notWorkingTitle", { count: away.length, who, where })}
        </span>
      }
      action={manage
        ? (
          <>
            {dismiss
              ? (
                <Button size="sm" variant="ghost" onClick={dismiss} disabled={busy}>
                  {say("notNow")}
                </Button>
              )
              : null}
            <Button
              size="sm"
              variant="primary"
              icon="plus"
              loading={busy}
              onClick={() => void add()}
            >
              {say("addSend", { count: away.length, who })}
            </Button>
          </>
        )
        : dismiss
        ? <Button size="sm" variant="ghost" onClick={dismiss}>{say("ok")}</Button>
        : null}
    >
      {error ??
        say(
          manage ? "waitingAdd" : "askManagersAdd",
          { count: away.length, where },
        )}
    </Notice>
  );
}
