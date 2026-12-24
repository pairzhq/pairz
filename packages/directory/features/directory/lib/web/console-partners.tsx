/**
 * Partners in staff's console (at `/console?tab=partners`): every partner,
 * newest first, with its link to copy, the org it is, the plugins approved for
 * it, its share, and how many orgs its link brought. Making one (an org, its
 * link's name, what it's called, its plugins and its share, starting from the
 * app's own terms); changing all but the link and the org; and ending its
 * link, or opening it again: the orgs it brought stay its orgs.
 */
import { type ReactNode, useEffect, useState } from "react";
import { Badge, Button, CopyButton, Dialog, Field, Input, Select, Textarea, Time } from "pairz/web";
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
import { ConsoleList, Failed, FormDialog, useAct, useAsked } from "./console-parts.tsx";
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
.partners-row { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 92px auto; min-height: 64px; }
.partners-who, .partners-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.partners-who small, .partners-what small { overflow: hidden; color: var(--muted-foreground); font-size: 12.5px;
  text-overflow: ellipsis; white-space: nowrap; }
.partners-end { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
@container console-tab (max-width: 700px) {
  .partners-row { grid-template-columns: minmax(0, 1fr) auto; }
  .partners-what { grid-column: 1 / -1; grid-row: 2; }
  .partners-end { grid-column: 1 / -1; justify-content: flex-start; }
}
`;

export function Partners({ orgs, ready }: { orgs: ConsoleOrg[]; ready: boolean }): ReactNode {
  const { answer: list, error, load } = useAsked(ready, askPartners);
  const [editing, setEditing] = useState<{ partner?: ConsolePartner }>();
  const [ending, setEnding] = useState<ConsolePartner>();
  const taken = new Set(list?.partners.map((p) => p.org));
  const add = (
    <Button variant="primary" icon="plus" disabled={!list} onClick={() => setEditing({})}>
      {say("newPartner")}
    </Button>
  );
  return (
    <div className="console-tab">
      <style href="console-partners" precedence="pairz">{STYLE}</style>
      <ConsoleList
        rows={list?.partners}
        error={error}
        load={() => void load()}
        count={(all) => say("partnersCount", { count: all.length })}
        add={add}
        height={64}
        empty={{
          icon: "users",
          title: say("noPartners"),
          about: say("noPartnersAbout"),
          action: add,
        }}
      >
        {(partner) => (
          <PartnerRow
            key={partner.partner}
            partner={partner}
            origin={location.origin}
            onChange={() => setEditing({ partner })}
            onEnd={() => setEnding(partner)}
          />
        )}
      </ConsoleList>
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
    <li className="console-item partners-row">
      <span className="partners-who">
        <span className="console-item-name" title={partner.title}>{partner.title}</span>
        <span className="console-item-code">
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
  const { busy, error, act } = useAct(open);
  useEffect(() => {
    if (open) setForm(formOf(partner, terms));
  }, [open]);
  const asked = partnerAsked(form);
  const approved = pluginsOf(form.plugins);
  const set = (field: keyof PartnerForm) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [field]: event.target.value }));
  const save = () => {
    if ("error" in asked) return;
    const { org, ...said } = asked;
    void act(() => partner ? changePartner(said) : createPartner({ org, ...said }), onDone);
  };
  return (
    <FormDialog
      open={open}
      close={close}
      title={partner ? say("changePartnerTitle", { title: partner.title }) : say("newPartner")}
      description={partner ? say("changePartnerAbout") : undefined}
      label={partner ? say("saveChanges") : say("makePartner")}
      ready={!("error" in asked)}
      why={"error" in asked ? asked.error : undefined}
      busy={busy}
      error={error}
      onSubmit={save}
    >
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
            value={approved.some((p) => p.name === form.plugin)
              ? form.plugin
              : ""}
            placeholder={say("appsDefault")}
            onChange={set("plugin")}
          >
            {approved.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          </Select>
        )}
      </Field>
      <div className="console-two">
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
    </FormDialog>
  );
}

/** Ends a partner's link, or opens it again. */
export function EndPartner(
  { partner, close, onDone }: { partner?: ConsolePartner; close(): void; onDone(): void },
): ReactNode {
  const { busy, error, act } = useAct(partner);
  const reopening = !!partner?.ended;
  return (
    <Dialog
      open={!!partner}
      onClose={close}
      size="sm"
      title={partner ? say(reopening ? "reopenTitle" : "endTitle", { title: partner.title }) : ""}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant={reopening ? "primary" : "destructive"}
            loading={busy}
            onClick={() =>
              partner &&
              void act(() => endPartner(partner.partner, !reopening), onDone)}
          >
            {say(reopening ? "reopenLink" : "endLink")}
          </Button>
        </>
      }
    >
      <p className="console-text">{say(reopening ? "reopenAbout" : "endAbout")}</p>
      <Failed error={error} />
    </Dialog>
  );
}
