/**
 * Gift codes in staff's console (at `/console?tab=codes`): making one (how many
 * dollars of credits, when they lapse, the last day it can be claimed, what
 * it's for), which shows the code just this once, with a way to copy it and a
 * clear word that it won't be shown again, since only its hash is kept. Then
 * every code, newest first: how much, for what, where it stands, which org
 * claimed it; and taking back one nobody has claimed.
 */
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Badge, Button, CopyButton, Dialog, Field, Input, Notice, Time } from "pairz/web";
import {
  type ConsoleOrg,
  createGiftCode,
  type GiftCode,
  giftCodes,
  revokeGiftCode,
} from "./orgs.ts";
import { codeStatus, dayOf, dollarsOf, newCodeOf, statusOf } from "./codes.ts";
import { ConsoleList, Failed, useAct, useAsked } from "./console-parts.tsx";
import { say } from "./words.ts";

const STYLE = `
.codes-row { grid-template-columns: 96px minmax(0, 1fr) minmax(120px, .8fr) 104px; }
.codes-amount { font-family: var(--font-display); font-size: 17px; font-weight: 650; letter-spacing: -.01em;
  font-variant-numeric: tabular-nums; }
.codes-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.4; }
.codes-what code { color: var(--secondary-foreground); font-size: 12px; }
.codes-what small { color: var(--muted-foreground); font-size: 12.5px; }
.codes-note { overflow: hidden; font-weight: 560; text-overflow: ellipsis; white-space: nowrap; }
.codes-end { display: flex; justify-content: flex-end; }
.codes-status { display: grid; justify-items: start; gap: 2px; min-width: 0; color: var(--muted-foreground); font-size: 12.5px; }
.codes-status span:last-child { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.codes-money::before { content: "$"; color: var(--muted-foreground); font-size: 14.5px; }
.codes-shown { display: flex; align-items: center; gap: 6px; padding: 12px 8px 12px 14px; border: 1px solid var(--border);
  border-radius: var(--radius-lg); background: var(--muted); }
.codes-shown code { flex: 1; min-width: 0; font-family: var(--font-mono); font-size: 14.5px; font-weight: 600; line-height: 1.5;
  overflow-wrap: anywhere; user-select: all; }
.codes-once { display: grid; gap: 12px; }
@container console-tab (max-width: 620px) {
  .codes-row { grid-template-columns: minmax(0, 1fr) auto; min-height: 0; }
  .codes-what { grid-column: 1 / -1; grid-row: 2; }
  .codes-status { grid-column: 1; grid-row: 3; }
  .codes-end { grid-column: 2; grid-row: 1; }
}
`;

export function GiftCodes({ orgs, ready }: { orgs: ConsoleOrg[]; ready: boolean }): ReactNode {
  const { answer: codes, error, load } = useAsked(ready, giftCodes);
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<{ code: string; amount: number }>();
  const [revoking, setRevoking] = useState<GiftCode>();
  const orgName = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;
  return (
    <div className="console-tab">
      <style href="console-codes" precedence="pairz">{STYLE}</style>
      <ConsoleList
        rows={codes}
        error={error}
        load={() => void load()}
        count={(all) => say("codesCount", { count: all.length })}
        add={
          <Button variant="primary" icon="plus" onClick={() => setMaking(true)}>
            {say("newGiftCode")}
          </Button>
        }
        height={56}
        empty={{
          icon: "star",
          title: say("noCodes"),
          about: say("noCodesAbout"),
          action: <Button icon="plus" onClick={() => setMaking(true)}>{say("newGiftCode")}</Button>,
        }}
      >
        {(code) => (
          <Row
            key={code.id}
            code={code}
            orgName={orgName}
            onRevoke={() => setRevoking(code)}
          />
        )}
      </ConsoleList>
      <NewCode
        open={making}
        close={() => setMaking(false)}
        onMade={(code, amount) => {
          setMaking(false);
          setMade({ code, amount });
          void load();
        }}
      />
      <ShownOnce made={made} close={() => setMade(undefined)} />
      <Revoke
        code={revoking}
        close={() => setRevoking(undefined)}
        onDone={() => {
          setRevoking(undefined);
          void load();
        }}
      />
    </div>
  );
}

export function Row(
  { code, orgName, onRevoke }: {
    code: GiftCode;
    orgName(id: string): string;
    onRevoke(): void;
  },
): ReactNode {
  const status = codeStatus(code);
  const { label, tone } = statusOf(status);
  const claimBy = status === "waiting" && code.until ? dayOf(code.until) : undefined;
  const terms = say(
    code.expires
      ? claimBy ? "termsLapseClaim" : "termsLapse"
      : claimBy
      ? "termsNoLapseClaim"
      : "termsNoLapse",
    { lapse: code.expires ? dayOf(code.expires) : "", until: claimBy ?? "" },
  );
  return (
    <li className="console-item codes-row">
      <span className="codes-amount">{dollarsOf(code.amount)}</span>
      <span className="codes-what">
        {code.note ? <span className="codes-note" title={code.note}>{code.note}</span> : null}
        <small>{terms}</small>
        <small>
          <code title={say("codeShortTitle")}>
            {code.short}
          </code>{" "}
          {say.nodes("codeMade", { time: <Time at={code.at} /> })}
        </small>
      </span>
      <span className="codes-status">
        <Badge tone={tone === "neutral" ? undefined : tone}>{label}</Badge>
        {code.org
          ? (
            <span title={code.org}>
              {say("claimedBy", {
                org: orgName(code.org),
                day: code.claimed ? dayOf(code.claimed) : "",
              })}
            </span>
          )
          : null}
      </span>
      <span className="codes-end">
        {status === "waiting"
          ? <Button size="sm" onClick={onRevoke}>{say("takeBack")}</Button>
          : null}
      </span>
    </li>
  );
}

const EMPTY = { amount: "", expires: "", until: "", note: "" };

export function NewCode(
  { open, close, onMade }: {
    open: boolean;
    close(): void;
    onMade(code: string, amount: number): void;
  },
): ReactNode {
  const [form, setForm] = useState(EMPTY);
  const { busy, error, act } = useAct(open);
  useEffect(() => {
    if (open) setForm(EMPTY);
  }, [open]);
  const asked = newCodeOf(form);
  const ready = !("error" in asked);
  const set = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [field]: event.target.value }));
  const go = (event?: FormEvent) => {
    event?.preventDefault();
    if ("error" in asked || busy) return;
    let code = "";
    void act(
      async () => void ({ code } = await createGiftCode(asked)),
      () => onMade(code, asked.amount),
    );
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={say("newGiftCode")}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button variant="primary" loading={busy} disabled={!ready} onClick={() => go()}>
            {ready ? say("makeCode", { amount: dollarsOf(asked.amount) }) : say("makeTheCode")}
          </Button>
        </>
      }
    >
      <form className="console-form" onSubmit={go}>
        <Field label={say("credits")}>
          {(control) => (
            <Input
              {...control}
              autoFocus
              inputMode="decimal"
              placeholder="25"
              className="codes-money"
              value={form.amount}
              onChange={set("amount")}
            />
          )}
        </Field>
        <div className="console-two">
          <Field label={say("lapseOn")} hint={say("lapseHint")}>
            {(control) => (
              <Input {...control} type="date" value={form.expires} onChange={set("expires")} />
            )}
          </Field>
          <Field label={say("claimBy")} hint={say("claimHint")}>
            {(control) => (
              <Input {...control} type="date" value={form.until} onChange={set("until")} />
            )}
          </Field>
        </div>
        <Field label={say("whatFor")} hint={say("whatForHint")}>
          {(control) => (
            <Input
              {...control}
              maxLength={200}
              placeholder={say("notePlaceholder")}
              value={form.note}
              onChange={set("note")}
            />
          )}
        </Field>
        <Failed error={error} />
      </form>
    </Dialog>
  );
}

/** The code, just this once. */
export function ShownOnce(
  { made, close }: { made?: { code: string; amount: number }; close(): void },
): ReactNode {
  return (
    <Dialog
      open={!!made}
      onClose={close}
      title={made ? say("yourCode", { amount: dollarsOf(made.amount) }) : ""}
      footer={<Button variant="primary" onClick={close}>{say("keptIt")}</Button>}
    >
      {made
        ? (
          <div className="codes-once">
            <div className="codes-shown">
              <code>{made.code}</code>
              <CopyButton text={made.code} label={say("copyCode")} />
            </div>
            <Notice tone="warning" title={say("notShownAgain")}>
              {say("notShownAgainAbout")}
            </Notice>
          </div>
        )
        : null}
    </Dialog>
  );
}

export function Revoke(
  { code, close, onDone }: { code?: GiftCode; close(): void; onDone(): void },
): ReactNode {
  const { busy, error, act } = useAct(code);
  return (
    <Dialog
      open={!!code}
      onClose={close}
      size="sm"
      title={code ? say("takeBackTitle", { amount: dollarsOf(code.amount) }) : ""}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="destructive"
            loading={busy}
            onClick={() => code && void act(() => revokeGiftCode(code.id), onDone)}
          >
            {say("takeItBack")}
          </Button>
        </>
      }
    >
      <p className="console-text">{say("takeBackAbout")}</p>
      <Failed error={error} />
    </Dialog>
  );
}
