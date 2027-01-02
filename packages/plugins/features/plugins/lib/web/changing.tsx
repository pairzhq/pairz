/**
 * What's asked before an installed plugin changes: another version (what it
 * brings, what it takes, what stays someone's, and what it reaches or
 * charges past what was agreed to), and taking it away (what goes, what
 * stays, and whether what someone wrote in it does). And the parts someone
 * changed, each beside the plugin's own, to take it with one press.
 */
import { type ReactNode, useState } from "react";
import { Button, Card, Checkbox, CodeBlock, ConfirmDialog, Notice } from "pairz/web";
import { formatList, sayText } from "pairz/web/words";
import type { Asks, Named, Offer, Shown, Update } from "../../contract.ts";
import { chargeSaid, fieldSaid, type For, kindSaid, removingSaid } from "./said.ts";
import { say } from "./words.ts";

const Parts = ({ title, parts }: { title: string; parts: Named[] }): ReactNode =>
  parts.length
    ? (
      <div>
        <dt>{title}</dt>
        <dd>{formatList(parts.map(({ kind, name }) => `${name} (${kindSaid(kind)})`))}</dd>
      </div>
    )
    : null;

/** What it reaches or charges past what was agreed to. */
export function Asked({ asks, shown }: { asks: Asks; shown: Shown }): ReactNode {
  const said = (charge: Asks["usual"][number]) => chargeSaid(charge, shown.adds.workflows);
  const more = [...asks.tools, ...asks.agents, ...asks.events];
  return (
    <Notice tone="warning" title={say("asksMore")}>
      <ul className="plugins-problems">
        {asks.integrations.map(({ url, tools }) => (
          <li key={url}>{say("asksService", { service: url, tools: formatList(tools) })}</li>
        ))}
        {more.length ? <li>{say("asksUses", { things: formatList(more) })}</li> : null}
        {asks.starts.map((name) => <li key={name}>{say("asksStarts", { name })}</li>)}
        {asks.charges.map(({ now, before }) => (
          <li key={now.name}>
            {before
              ? say("asksPrice", {
                name: sayText(now.title),
                price: said(now),
                before: said(before),
              })
              : say("asksNewPrice", { name: sayText(now.title), price: said(now) })}
          </li>
        ))}
        {asks.usual.map((charge) => (
          <li key={charge.name}>{say("asksUsual", { name: sayText(charge.title) })}</li>
        ))}
      </ul>
    </Notice>
  );
}

/** Asking before another version replaces the one that's there. */
export function UpdateDialog(
  { shown, update, onUpdate, onClose }: {
    shown: Shown;
    update: Update;
    onUpdate(): Promise<unknown>;
    onClose(): void;
  },
): ReactNode {
  const { version, adds, changes, drops, keeps, asks } = update;
  // The version it has, made before it had all its parts.
  const rest = version === shown.version;
  return (
    <ConfirmDialog
      title={rest
        ? say("restTitle", { name: shown.title })
        : say("updateTitle", { name: shown.title, version })}
      message={say(rest ? "restAsk" : "updateNote")}
      confirmLabel={say(rest ? "rest" : "update")}
      onConfirm={onUpdate}
      onClose={onClose}
    >
      <div className="plugins-confirm">
        {asks ? <Asked asks={asks} shown={shown} /> : null}
        <dl className="plugins-changes">
          <Parts title={say("brings")} parts={adds} />
          <Parts title={say("replaces")} parts={changes} />
          <Parts title={say("takes")} parts={drops} />
          <Parts title={say("leaves")} parts={keeps} />
        </dl>
      </div>
    </ConfirmDialog>
  );
}

/** Asking before it's taken away: `onRemove` is given the parts someone changed that go too. */
export function RemoveDialog(
  { shown, whom, onRemove, onClose }: {
    shown: Shown;
    whom: For;
    onRemove(discard: string[]): Promise<unknown>;
    onClose(): void;
  },
): ReactNode {
  const [discard, setDiscard] = useState<string[]>([]);
  const toggle = (part: string, keep: boolean) =>
    setDiscard((now) => keep ? now.filter((one) => one !== part) : [...now, part]);
  const { title, note } = removingSaid(whom, shown.title);
  return (
    <ConfirmDialog
      title={title}
      message={note}
      confirmLabel={say("remove")}
      danger
      onConfirm={() => onRemove(discard)}
      onClose={onClose}
    >
      {shown.edited.length
        ? (
          <div className="plugins-confirm">
            <p>{say("removeEdited")}</p>
            {shown.edited.map(({ part, kind, name }) => (
              <Checkbox
                key={part}
                label={say("keep", { name, kind: kindSaid(kind) })}
                checked={!discard.includes(part)}
                onChange={(event) => toggle(part, event.currentTarget.checked)}
              />
            ))}
          </div>
        )
        : null}
    </ConfirmDialog>
  );
}

/** How many lines of a part show at once. */
const LINES = 12;

/** The parts someone changed that this version says otherwise, each beside the plugin's own. */
export function Offers(
  { offers, busy, onTake }: {
    offers: Offer[];
    /** The part being taken. */
    busy?: string;
    onTake(part: string): void;
  },
): ReactNode {
  return (
    <section className="plugins-section">
      <h3>{say("changedHere")}</h3>
      <p className="plugins-about">{say("changedNote")}</p>
      {offers.map(({ part, kind, name, gone, differences }) => (
        <Card key={part} as="div" className="plugins-offer">
          <div className="plugins-head">
            <div className="plugins-text">
              <span className="plugins-kind">{kindSaid(kind)}</span>
              <span className="plugins-name">{name}</span>
              {gone ? <p className="plugins-about">{say("goneNote")}</p> : null}
            </div>
            <Button
              size="sm"
              aria-label={say("takeNamed", { name })}
              loading={busy === part}
              disabled={busy !== undefined}
              onClick={() =>
                onTake(part)}
            >
              {say(gone ? "bringBack" : "take")}
            </Button>
          </div>
          {gone
            ? null
            : differences.map(({ what, yours, theirs }) => (
              <div key={what} className="plugins-sides">
                <CodeBlock
                  title={`${fieldSaid(what)}: ${say("yours")}`}
                  code={yours}
                  empty={say("nothing")}
                  height={LINES}
                />
                <CodeBlock
                  title={`${fieldSaid(what)}: ${say("theirs")}`}
                  code={theirs}
                  empty={say("nothing")}
                  height={LINES}
                />
              </div>
            ))}
        </Card>
      ))}
    </section>
  );
}
