/**
 * Paying partners, in staff's console (at `/console?tab=payouts`): what this
 * month pays each partner, worked out now, with what's held and what was paid
 * before; approving it, once the total and every amount have been read; and
 * the payouts there were, with how each stands. Amounts that changed since
 * they were shown aren't approved: they're shown again. A payout made by hand,
 * or that its provider never answered about, is said here to have been paid,
 * or not.
 */
import { type ReactNode, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Input,
  message,
  Notice,
  Skeleton,
  Time,
} from "pairz/web";
import { dollarsOf } from "./codes.ts";
import {
  approvePayouts,
  checkPayouts,
  type ConsolePayout,
  type ConsolePayouts,
  payouts as askPayouts,
  settlePayout,
} from "./orgs.ts";
import { approvable, monthSaid, payoutSaid } from "./payouts.ts";
import { say } from "./words.ts";

const STYLE = `
.payouts { container: payouts / inline-size; display: grid; gap: 14px; }
.payouts-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.payouts-tools h2, .payouts-tools p { margin: 0; }
.payouts-tools h2 { font-size: 16px; }
.payouts-tools p { color: var(--muted-foreground); font-size: 13px; }
.payouts-end { display: flex; flex-wrap: wrap; gap: 8px; }
.payouts-list { display: grid; margin: 0; padding: 0; list-style: none; border: 1px solid var(--border);
  border-radius: var(--radius-lg); background: var(--card); overflow: hidden; }
.payouts-row { display: grid; grid-template-columns: minmax(0, 1.4fr) 110px minmax(0, 1fr) auto; align-items: center;
  gap: 8px 16px; min-height: 58px; padding: 10px 14px; font-size: 13.5px; line-height: 1.45; }
.payouts-row + .payouts-row { border-top: 1px solid var(--border); }
.payouts-who { display: grid; gap: 1px; min-width: 0; }
.payouts-who b { overflow: hidden; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.payouts-row small { color: var(--muted-foreground); font-size: 12.5px; }
.payouts-amount { font-variant-numeric: tabular-nums; font-weight: 620; }
.payouts-text { margin: 0 0 12px; color: var(--secondary-foreground); font-size: 14px; line-height: 1.55; }
.payouts-sum { display: grid; gap: 6px; margin: 0; }
.payouts-sum > div { display: flex; justify-content: space-between; gap: 16px; font-size: 14px; }
.payouts-sum dd { margin: 0; font-variant-numeric: tabular-nums; }
.payouts-sum > div:last-child { padding-top: 6px; border-top: 1px solid var(--border); font-weight: 650; }
@container payouts (max-width: 640px) {
  .payouts-row { grid-template-columns: minmax(0, 1fr) auto; }
  .payouts-about { grid-column: 1 / -1; grid-row: 2; }
}
`;

export function Payouts({ ready }: { ready: boolean }): ReactNode {
  const [list, setList] = useState<ConsolePayouts | { on: false }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);
  const [settling, setSettling] = useState<ConsolePayout>();
  const load = async () => {
    try {
      setList(await askPayouts());
      setError(undefined);
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => {
    if (ready) void load();
  }, [ready]);
  const check = async () => {
    setBusy(true);
    try {
      await checkPayouts();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  if (list && !list.on) {
    return <EmptyState icon="users" title={say("payoutsOff")}>{say("payoutsOffAbout")}</EmptyState>;
  }
  return (
    <div className="payouts">
      <style href="console-payouts" precedence="pairz">{STYLE}</style>
      {error
        ? (
          <Notice
            tone="destructive"
            role="alert"
            action={<Button size="sm" onClick={() => void load()}>{say("tryAgain")}</Button>}
          >
            {error}
          </Notice>
        )
        : null}
      {!list && !error
        ? (
          <div className="payouts-list" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} height={58} radius="sm" />)}
          </div>
        )
        : null}
      {list?.on
        ? (
          <PayoutsShown
            list={list}
            busy={busy}
            onApprove={() => setApproving(true)}
            onCheck={() => void check()}
            onSettle={setSettling}
          />
        )
        : null}
      {list?.on
        ? (
          <ApprovePayouts
            open={approving}
            list={list}
            close={() => setApproving(false)}
            onDone={() => {
              setApproving(false);
              void load();
            }}
            onChanged={load}
          />
        )
        : null}
      <SettlePayout
        payout={settling}
        title={list?.on ? titleIn(list, settling?.partner) : undefined}
        close={() => setSettling(undefined)}
        onDone={() => {
          setSettling(undefined);
          void load();
        }}
      />
    </div>
  );
}

/** What a partner is called. */
const titleIn = (list: ConsolePayouts, partner?: string): string | undefined =>
  list.partners.find((p) => p.partner === partner)?.title ?? partner;

/** This month's amounts, and the payouts there were. */
export function PayoutsShown(
  { list, busy, onApprove, onCheck, onSettle }: {
    list: ConsolePayouts;
    busy: boolean;
    onApprove(): void;
    onCheck(): void;
    onSettle(payout: ConsolePayout): void;
  },
): ReactNode {
  const { payouts, total } = approvable(list);
  const month = monthSaid(list.month);
  return (
    <>
      <div className="payouts-tools">
        <div>
          <h2>{say("payoutsOf", { month })}</h2>
          <p>
            {say("payoutsAbout", { days: list.hold })}
            {list.minimum ? ` ${say("payoutsLeast", { amount: dollarsOf(list.minimum) })}` : ""}
          </p>
        </div>
        <Button variant="primary" disabled={!payouts.length} onClick={onApprove}>
          {payouts.length ? say("approveTotal", { amount: dollarsOf(total) }) : say("nothingDue")}
        </Button>
      </div>
      {list.sandbox ? <Notice tone="info">{say("payoutsSandbox")}</Notice> : null}
      {list.partners.length
        ? (
          <ul className="payouts-list">
            {list.partners.map((p) => (
              <li key={p.partner} className="payouts-row">
                <span className="payouts-who">
                  <b>{p.title}</b>
                  <small>{say("payingOrgs", { count: p.paying })}</small>
                </span>
                <span className="payouts-amount">{dollarsOf(p.pays || p.pending)}</span>
                <span className="payouts-about">
                  <small>
                    {say("heldAndPaid", { held: dollarsOf(p.held), paid: dollarsOf(p.paid) })}
                  </small>
                </span>
                <span>
                  {p.pays > 0
                    ? p.can
                      ? <Badge tone="primary">{say("toApprove")}</Badge>
                      : <Badge tone="warning">{say("noPayee")}</Badge>
                    : <Badge>{say(p.pending < 0 ? "carriesOver" : "waitsNext")}</Badge>}
                </span>
              </li>
            ))}
          </ul>
        )
        : <EmptyState icon="users" title={say("noPartners")}>{say("noPartnersAbout")}</EmptyState>}
      {list.payouts.length
        ? (
          <>
            <div className="payouts-tools">
              <h2>{say("payoutsMade")}</h2>
              <Button size="sm" loading={busy} onClick={onCheck}>{say("checkPayouts")}</Button>
            </div>
            <ul className="payouts-list">
              {list.payouts.map((p) => (
                <PayoutRow
                  key={`${p.partner} ${p.at}`}
                  payout={p}
                  title={titleIn(list, p.partner)!}
                  onSettle={() => onSettle(p)}
                />
              ))}
            </ul>
          </>
        )
        : null}
    </>
  );
}

function PayoutRow(
  { payout, title, onSettle }: { payout: ConsolePayout; title: string; onSettle(): void },
): ReactNode {
  const { label, tone } = payoutSaid(payout.state);
  return (
    <li className="payouts-row">
      <span className="payouts-who">
        <b>{title}</b>
        <small>
          {say.nodes("approvedByAt", {
            month: monthSaid(payout.month),
            who: payout.by,
            time: <Time at={payout.at} />,
          })}
        </small>
      </span>
      <span className="payouts-amount">{dollarsOf(payout.amount)}</span>
      <span className="payouts-about">
        <Badge tone={tone}>{label}</Badge> <small>{payout.why ?? payout.ref}</small>
      </span>
      <span>
        {payout.byHand ? <Button size="sm" onClick={onSettle}>{say("settlePayout")}</Button> : null}
      </span>
    </li>
  );
}

/** Every amount and the total, read once more before they go. */
export function ApprovePayouts(
  { open, list, close, onDone, onChanged }: {
    open: boolean;
    list: ConsolePayouts;
    close(): void;
    onDone(): void;
    /** They changed since: ask again, and show them as they are. */
    onChanged(): Promise<void>;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setBusy(false);
    setError(undefined);
  }, [open]);
  const { payouts, total } = approvable(list);
  const go = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await approvePayouts({ month: list.month, payouts });
      onDone();
    } catch (e) {
      setError(message(e));
      await onChanged();
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={say("approvePayoutsTitle", { month: monthSaid(list.month) })}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!payouts.length}
            onClick={() => void go()}
          >
            {say(list.byHand ? "approveTotal" : "payTotal", { amount: dollarsOf(total) })}
          </Button>
        </>
      }
    >
      <p className="payouts-text">
        {say(list.byHand ? "approveByHandAbout" : "approvePayoutsAbout")}
      </p>
      <dl className="payouts-sum">
        {payouts.map(({ partner, amount }) => (
          <div key={partner}>
            <dt>{titleIn(list, partner)}</dt>
            <dd>{dollarsOf(amount)}</dd>
          </div>
        ))}
        <div>
          <dt>{say("payoutsTotal")}</dt>
          <dd>{dollarsOf(total)}</dd>
        </div>
      </dl>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}

/** What became of a payout nobody else will say: it was paid, or it never went. */
export function SettlePayout(
  { payout, title, close, onDone }: {
    payout?: ConsolePayout;
    /** What its partner is called. */
    title?: string;
    close(): void;
    onDone(): void;
  },
): ReactNode {
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setRef("");
    setBusy(false);
    setError(undefined);
  }, [payout]);
  const go = async (paid: boolean) => {
    if (!payout) return;
    setBusy(true);
    try {
      const { partner, month } = payout;
      await settlePayout({ partner, month, paid, ...(ref.trim() ? { ref: ref.trim() } : {}) });
      onDone();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={!!payout}
      onClose={close}
      size="sm"
      title={say("settleTitle")}
      footer={
        <>
          <Button disabled={busy} onClick={() => void go(false)}>{say("neverPaid")}</Button>
          <Button variant="primary" loading={busy} onClick={() => void go(true)}>
            {say("wasPaid")}
          </Button>
        </>
      }
    >
      {payout
        ? (
          <dl className="payouts-sum">
            <div>
              <dt>{title ?? payout.partner} · {monthSaid(payout.month)}</dt>
              <dd>{dollarsOf(payout.amount)}</dd>
            </div>
          </dl>
        )
        : null}
      <p className="payouts-text">{say("settleAbout")}</p>
      <Field label={say("payoutRef")} hint={say("payoutRefHint")}>
        {(control) => (
          <Input
            {...control}
            maxLength={200}
            value={ref}
            onChange={(event) => setRef(event.target.value)}
          />
        )}
      </Field>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
