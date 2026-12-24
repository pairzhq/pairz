/**
 * The org page's Partner section (kind `partner.org`, at `/org?tab=partner`),
 * in an org that's a partner, for who runs it: its link to copy, the plugin
 * the orgs it brings start with (chosen among those approved for it), how many
 * signed up and how many have paid, what it earned (due, held and paid), and
 * where it's paid, which it says on the payout provider's own page. Counts and
 * amounts: never which orgs.
 */
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Dialog,
  Field,
  Input,
  message,
  Notice,
  Select,
  Skeleton,
} from "pairz/web";
import { dollarsOf } from "./codes.ts";
import type { PayoutState } from "./orgs.ts";
import { monthSaid, payoutSaid } from "./payouts.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What an org that's a partner sees of itself (`partner.mine`). */
export type PartnerStanding = {
  title: string;
  link: string;
  ended?: string;
  plugin?: string;
  plugins: { name: string; version?: string; priced: string[] }[];
  brought: number;
  earnings?: {
    paying: number;
    pending: number;
    held: number;
    paid: number;
    hold: number;
    minimum?: number;
    sandbox?: boolean;
    payouts: { month: string; amount: number; state: PayoutState }[];
  };
  payee?: { made: boolean; ready?: boolean };
};

const STYLE = `
.partner { display: grid; gap: 16px; }
.partner p { margin: 0; color: var(--secondary-foreground); font-size: 13.5px; line-height: 1.55; }
.partner-link { display: flex; align-items: center; gap: 6px; min-width: 0; margin-bottom: 8px; }
.partner-link code { min-width: 0; overflow-wrap: anywhere; font-size: 13.5px; }
.partner-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 14px; margin: 0; }
.partner-stats > div { display: grid; gap: 2px; }
.partner-stats dt { color: var(--muted-foreground); font-size: 12.5px; }
.partner-stats dd { margin: 0; font-family: var(--font-display); font-size: 20px; font-weight: 650;
  font-variant-numeric: tabular-nums; }
.partner-list { display: grid; margin: 12px 0 0; padding: 0; list-style: none; }
.partner-list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px;
  padding: 9px 0; border-top: 1px solid var(--border); font-size: 13.5px; }
.partner-list small { color: var(--muted-foreground); font-size: 12.5px; }
.partner-form { display: grid; gap: 14px; }
.partner-form .pairz-select, .partner-plugin .pairz-select { width: 100%; }
`;

export const partnerView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <PartnerPage call={ctx.call} />
);

function PartnerPage({ call }: { call: Call }): ReactNode {
  const [standing, setStanding] = useState<PartnerStanding | null>();
  const [error, setError] = useState<string>();
  const load = async () => {
    try {
      setStanding(await call<PartnerStanding | null>("partner.mine"));
      setError(undefined);
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => void load(), []);
  if (error) {
    return (
      <Notice
        tone="destructive"
        role="alert"
        action={<Button size="sm" onClick={() => void load()}>{say("tryAgain")}</Button>}
      >
        {error}
      </Notice>
    );
  }
  if (!standing) return <Skeleton height={160} radius="xl" />;
  return <PartnerShown standing={standing} origin={location.origin} call={call} onChange={load} />;
}

export function PartnerShown(
  { standing, origin, call, onChange }: {
    standing: PartnerStanding;
    origin: string;
    call: Call;
    onChange(): Promise<void>;
  },
): ReactNode {
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const { earnings, payee, plugins } = standing;
  const link = `${origin}${standing.link}`;
  const choose = async (plugin: string) => {
    try {
      await call("partner.choose", { plugin: plugin || null });
      setError(undefined);
    } catch (e) {
      setError(message(e));
    }
    await onChange();
  };
  const toForm = async (input: Record<string, unknown> = {}) => {
    const { url } = await call<{ url: string }>("partner.payee", input);
    location.assign(url);
  };
  return (
    <div className="partner">
      <style href="partner-org" precedence="pairz">{STYLE}</style>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      <Card title={say("yourLink")} icon="send">
        <div className="partner-link">
          <code>{link}</code>
          <CopyButton text={link} label={say("copyLink")} />
          {standing.ended ? <Badge>{say("partnerEnded")}</Badge> : null}
        </div>
        <p>{say("yourLinkAbout")}</p>
      </Card>
      <Card title={say("yourPlugins")} icon="shield">
        <div className="partner-plugin">
          <Field label={say("defaultPlugin")} hint={say("yourDefaultHint")}>
            {(control) => (
              <Select
                {...control}
                value={standing.plugin ?? ""}
                placeholder={say("appsDefault")}
                onChange={(event) => void choose(event.target.value)}
              >
                <option value="">{say("appsDefault")}</option>
                {plugins.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        {plugins.length
          ? (
            <ul className="partner-list">
              {plugins.map((p) => (
                <li key={p.name}>
                  <span>
                    {p.name} <small>{p.version ?? say("anyVersion")}</small>
                  </span>
                  <small>
                    {p.priced.length
                      ? say("pricesApproved", { versions: p.priced.join(", ") })
                      : say("noPricesApproved")}
                  </small>
                </li>
              ))}
            </ul>
          )
          : <p>{say("noneApprovedYet")}</p>}
      </Card>
      <Card title={say("yourCustomers")} icon="users">
        <dl className="partner-stats">
          <div>
            <dt>{say("signedUp")}</dt>
            <dd>{standing.brought}</dd>
          </div>
          {earnings
            ? (
              <div>
                <dt>{say("havePaid")}</dt>
                <dd>{earnings.paying}</dd>
              </div>
            )
            : null}
        </dl>
      </Card>
      {earnings
        ? (
          <Card title={say("yourEarnings")} icon="chart">
            {earnings.sandbox ? <Notice tone="info">{say("payoutsSandbox")}</Notice> : null}
            <dl className="partner-stats">
              <div>
                <dt>{say("earnedDue")}</dt>
                <dd>{dollarsOf(earnings.pending)}</dd>
              </div>
              <div>
                <dt>{say("earnedHeld")}</dt>
                <dd>{dollarsOf(earnings.held)}</dd>
              </div>
              <div>
                <dt>{say("earnedPaid")}</dt>
                <dd>{dollarsOf(earnings.paid)}</dd>
              </div>
            </dl>
            <p>
              {say("yourEarningsAbout", { days: earnings.hold })}
              {earnings.minimum
                ? ` ${say("payoutsLeast", { amount: dollarsOf(earnings.minimum) })}`
                : ""}
            </p>
            {earnings.payouts.length
              ? (
                <ul className="partner-list">
                  {earnings.payouts.map((p) => (
                    <li key={p.month}>
                      <span>{monthSaid(p.month)}</span>
                      <span>
                        {dollarsOf(p.amount)}{" "}
                        <Badge tone={payoutSaid(p.state).tone}>{payoutSaid(p.state).label}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )
              : null}
          </Card>
        )
        : null}
      {payee
        ? (
          <Card
            title={say("howPaid")}
            icon="shield"
            action={
              <>
                {payee.made && payee.ready === false
                  ? (
                    <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
                      {say("anotherCountry")}
                    </Button>
                  )
                  : null}
                <Button
                  size="sm"
                  variant={payee.ready ? undefined : "primary"}
                  onClick={() => {
                    if (!payee.made) return setAsking(true);
                    toForm().catch((e) => setError(message(e)));
                  }}
                >
                  {say(payee.ready ? "changePayee" : "setUpPayee")}
                </Button>
              </>
            }
          >
            <p>{say(payee.ready ? "payeeReady" : payee.made ? "payeeWaits" : "payeeNone")}</p>
          </Card>
        )
        : null}
      <PayeeDialog open={asking} close={() => setAsking(false)} toForm={toForm} />
    </div>
  );
}

/** A country's name, from its two letters, where the browser knows it. */
const countryName = (code: string): string | undefined => {
  try {
    const name = /^[A-Z]{2}$/.test(code)
      ? new Intl.DisplayNames(undefined, { type: "region", fallback: "none" }).of(code)
      : undefined;
    return name || undefined;
  } catch {
    return undefined;
  }
};

/** What the provider must know before it asks the rest on its own page. */
export function PayeeDialog(
  { open, close, toForm }: {
    open: boolean;
    close(): void;
    toForm(input: { country: string; kind: string }): Promise<void>;
  },
): ReactNode {
  const [country, setCountry] = useState("");
  const [kind, setKind] = useState("individual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const code = country.trim().toUpperCase();
  const go = async (event?: FormEvent) => {
    event?.preventDefault();
    if (code.length !== 2 || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await toForm({ country: code, kind });
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      size="sm"
      title={say("howPaid")}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={code.length !== 2}
            onClick={() => void go()}
          >
            {say("continueToBank")}
          </Button>
        </>
      }
    >
      <form className="partner-form" onSubmit={(event) => void go(event)}>
        <Field label={say("payeeCountry")} hint={countryName(code) ?? say("payeeCountryHint")}>
          {(control) => (
            <Input
              {...control}
              maxLength={2}
              autoCapitalize="characters"
              spellCheck={false}
              value={country}
              onChange={(event) => setCountry(event.target.value)}
            />
          )}
        </Field>
        <Field label={say("payeeKind")} hint={say("payeeBankHint")}>
          {(control) => (
            <Select
              {...control}
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="individual">{say("payeePerson")}</option>
              <option value="company">{say("payeeCompany")}</option>
            </Select>
          )}
        </Field>
        <button type="submit" hidden />
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}
