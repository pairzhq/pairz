/**
 * Partners in staff's console (at `/console?tab=partners`): every partner,
 * newest first, with its link to copy, the org it is, the plugins approved for
 * it, its share, and how many orgs its link brought. Making one (an org, its
 * link's name, what it's called, its plugins and its share, starting from the
 * app's own terms); changing all but the link and the org; and ending its
 * link, or opening it again: the orgs it brought stay its orgs.
 */
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  EmptyState,
  Field,
  Input,
  message,
  Notice,
  Select,
  Skeleton,
  Textarea,
  Time,
} from "pairz/web";
import {
  changePartner,
  type ConsoleOrg,
  type ConsolePartner,
  createPartner,
  endPartner,
  orgName,
  partners as askPartners,
  type PartnerTerms,
} from "./orgs.ts";
import {
  formOf,
  linkOf,
  partnerAsked,
  type PartnerForm,
  pluginLines,
  pluginsOf,
  termsSaid,
} from "./partners.ts";
import { say } from "./words.ts";

const STYLE = `
.partners { container: partners / inline-size; display: grid; gap: 14px; }
.partners-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.partners-tools p { margin: 0; color: var(--muted-foreground); font-size: 13px; }
.partners-list { display: grid; margin: 0; padding: 0; list-style: none; border: 1px solid var(--border);
  border-radius: var(--radius-lg); background: var(--card); overflow: hidden; }
.partners-row { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 92px auto; align-items: center;
  gap: 8px 16px; min-height: 64px; padding: 10px 14px; }
.partners-row + .partners-row { border-top: 1px solid var(--border); }
.partners-who, .partners-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.partners-who small, .partners-what small { overflow: hidden; color: var(--muted-foreground); font-size: 12.5px;
  text-overflow: ellipsis; white-space: nowrap; }
.partners-title { overflow: hidden; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.partners-link { display: flex; align-items: center; gap: 4px; min-width: 0; }
.partners-link code { min-width: 0; overflow: hidden; color: var(--secondary-foreground); font-size: 12px;
  text-overflow: ellipsis; white-space: nowrap; }
.partners-link .pairz-copy { margin: -4px 0; }
.partners-end { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.partners-form { display: grid; gap: 14px; }
.partners-form .pairz-select { width: 100%; }
.partners-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px; align-items: start; }
.partners-text { margin: 0; color: var(--secondary-foreground); font-size: 14px; line-height: 1.55; }
@container partners (max-width: 700px) {
  .partners-row { grid-template-columns: minmax(0, 1fr) auto; }
  .partners-what { grid-column: 1 / -1; grid-row: 2; }
  .partners-end { grid-column: 1 / -1; justify-content: flex-start; }
}
@media (max-width: 480px) {
  .partners-two { grid-template-columns: minmax(0, 1fr); }
}
`;

export function Partners({ orgs, ready }: { orgs: ConsoleOrg[]; ready: boolean }): ReactNode {
  const [list, setList] = useState<{ partners: ConsolePartner[]; terms?: PartnerTerms }>();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<{ partner?: ConsolePartner }>();
  const [ending, setEnding] = useState<ConsolePartner>();
  const load = async () => {
    try {
      setList(await askPartners());
      setError(undefined);
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => {
    if (ready) void load();
  }, [ready]);
  const taken = new Set(list?.partners.map((p) => p.org));
  const add = (
    <Button variant="primary" icon="plus" disabled={!list} onClick={() => setEditing({})}>
      {say("newPartner")}
    </Button>
  );
  return (
    <div className="partners">
      <style href="console-partners" precedence="pairz">{STYLE}</style>
      <div className="partners-tools">
        <p>{list ? say("partnersCount", { count: list.partners.length }) : " "}</p>
        {add}
      </div>
      {error && !list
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
          <div className="partners-list" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} height={64} radius="sm" />)}
          </div>
        )
        : null}
      {list && !list.partners.length
        ? (
          <EmptyState icon="users" title={say("noPartners")} action={add}>
            {say("noPartnersAbout")}
          </EmptyState>
        )
        : null}
      {list?.partners.length
        ? (
          <ul className="partners-list">
            {list.partners.map((partner) => (
              <PartnerRow
                key={partner.partner}
                partner={partner}
                origin={location.origin}
                onChange={() => setEditing({ partner })}
                onEnd={() => setEnding(partner)}
              />
            ))}
          </ul>
        )
        : null}
      <PartnerDialog
        open={!!editing}
        partner={editing?.partner}
        terms={list?.terms}
        orgs={orgs.filter((o) => !taken.has(o.id))}
        close={() => setEditing(undefined)}
        onDone={() => {
          setEditing(undefined);
          void load();
        }}
      />
      <EndPartner
        partner={ending}
        close={() => setEnding(undefined)}
        onDone={() => {
          setEnding(undefined);
          void load();
        }}
      />
    </div>
  );
}

export function PartnerRow(
  { partner, origin, onChange, onEnd }: {
    partner: ConsolePartner;
    origin: string;
    onChange(): void;
    onEnd(): void;
  },
): ReactNode {
  const link = linkOf(origin, partner.partner);
  const plugins = pluginLines(partner.plugins).replaceAll("\n", ", ");
  return (
    <li className="partners-row">
      <span className="partners-who">
        <span className="partners-title" title={partner.title}>{partner.title}</span>
        <span className="partners-link">
          <code title={link}>{link}</code>
          <CopyButton text={link} label={say("copyLink")} />
        </span>
        <small title={partner.org}>
          {partner.orgName ?? partner.org}{" "}
          {say.nodes("partnerSince", { time: <Time at={partner.at} /> })}
        </small>
      </span>
      <span className="partners-what">
        <span>{termsSaid(partner.terms)}</span>
        <small title={plugins}>
          {plugins ? say("approvedFor", { plugins }) : say("noneApproved")}
        </small>
        <small>
          {partner.plugin
            ? say("startsWith", { plugin: partner.plugin })
            : say("startsWithDefault")}
          {" · "}
          {say("orgsBrought", { count: partner.brought })}
        </small>
      </span>
      <span>
        {partner.ended
          ? <Badge>{say("partnerEnded")}</Badge>
          : <Badge tone="success">{say("partnerWorks")}</Badge>}
      </span>
      <span className="partners-end">
        <Button size="sm" onClick={onChange}>{say("changePartner")}</Button>
        <Button size="sm" onClick={onEnd}>
          {partner.ended ? say("reopenLink") : say("endLink")}
        </Button>
      </span>
    </li>
  );
}

/** A new partner, or one as it is, to change. */
export function PartnerDialog(
  { open, partner, terms, orgs, close, onDone }: {
    open: boolean;
    partner?: ConsolePartner;
    terms?: PartnerTerms;
    orgs: ConsoleOrg[];
    close(): void;
    onDone(): void;
  },
): ReactNode {
  const [form, setForm] = useState<PartnerForm>(() => formOf(partner, terms));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!open) return;
    setForm(formOf(partner, terms));
    setBusy(false);
    setError(undefined);
  }, [open]);
  const asked = partnerAsked(form);
  const ready = !("error" in asked);
  const approved = pluginsOf(form.plugins);
  const set = (field: keyof PartnerForm) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [field]: event.target.value }));
  const go = async (event?: FormEvent) => {
    event?.preventDefault();
    if ("error" in asked || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const { org, ...said } = asked;
      await (partner ? changePartner(said) : createPartner({ org, ...said }));
      onDone();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={partner ? say("changePartnerTitle", { title: partner.title }) : say("newPartner")}
      description={partner ? say("changePartnerAbout") : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!ready}
            title={"error" in asked ? asked.error : undefined}
            onClick={() => void go()}
          >
            {partner ? say("saveChanges") : say("makePartner")}
          </Button>
        </>
      }
    >
      <form className="partners-form" onSubmit={(event) => void go(event)}>
        {partner ? null : (
          <>
            <Field label={say("partnerOrg")} hint={say("partnerOrgHint")}>
              {(control) => (
                <Select
                  {...control}
                  value={form.org}
                  placeholder={say("chooseAnOrg")}
                  onChange={set("org")}
                >
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.kind === "personal" ? `${o.name} (${orgName(o)})` : o.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={say("linkName")} hint={say("linkNameHint")}>
              {(control) => (
                <Input
                  {...control}
                  addon="/join/"
                  maxLength={40}
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.partner}
                  onChange={set("partner")}
                />
              )}
            </Field>
          </>
        )}
        <Field label={say("partnerTitle")} hint={say("partnerTitleHint")}>
          {(control) => (
            <Input {...control} maxLength={80} value={form.title} onChange={set("title")} />
          )}
        </Field>
        <Field label={say("approvedPlugins")} hint={say("approvedPluginsHint")}>
          {(control) => (
            <Textarea
              {...control}
              rows={3}
              spellCheck={false}
              value={form.plugins}
              onChange={set("plugins")}
            />
          )}
        </Field>
        <Field label={say("defaultPlugin")} hint={say("defaultPluginHint")}>
          {(control) => (
            <Select
              {...control}
              value={approved.some((p) => p.name === form.plugin) ? form.plugin : ""}
              placeholder={say("appsDefault")}
              onChange={set("plugin")}
            >
              {approved.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            </Select>
          )}
        </Field>
        <div className="partners-two">
          <Field label={say("percentOf")} hint={say("percentHint")}>
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                addonEnd="%"
                value={form.percent}
                onChange={set("percent")}
              />
            )}
          </Field>
          <Field label={say("keepFirst")} hint={say("keepHint")}>
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                addon="$"
                value={form.keep}
                onChange={set("keep")}
              />
            )}
          </Field>
        </div>
        <button type="submit" hidden />
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

/** Ends a partner's link, or opens it again. */
export function EndPartner(
  { partner, close, onDone }: { partner?: ConsolePartner; close(): void; onDone(): void },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setBusy(false);
    setError(undefined);
  }, [partner]);
  const reopening = !!partner?.ended;
  return (
    <Dialog
      open={!!partner}
      onClose={close}
      size="sm"
      title={partner
        ? say(reopening ? "reopenTitle" : "endTitle", { title: partner.title })
        : ""}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant={reopening ? "primary" : "destructive"}
            loading={busy}
            onClick={async () => {
              if (!partner) return;
              setBusy(true);
              try {
                await endPartner(partner.partner, !reopening);
                onDone();
              } catch (e) {
                setError(message(e));
                setBusy(false);
              }
            }}
          >
            {say(reopening ? "reopenLink" : "endLink")}
          </Button>
        </>
      }
    >
      <p className="partners-text">{say(reopening ? "reopenAbout" : "endAbout")}</p>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
