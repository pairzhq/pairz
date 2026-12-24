/**
 * Plugin versions approved to set prices, in staff's console (at
 * `/console?tab=plugins`): each exact version, by the hash of its content, with
 * who approved it and when, newest first; approving one; and taking an
 * approval back, which stays listed with who took it back.
 */
import { type ReactNode, useEffect, useState } from "react";
import { Badge, Button, CopyButton, Dialog, Field, Input, Time } from "pairz/web";
import { ConsoleList, Failed, FormDialog, useAct, useAsked } from "./console-parts.tsx";
import {
  type ApprovedPlugin,
  approvedPlugins,
  approvePlugin,
  type ExactPlugin,
  withdrawPlugin,
} from "./orgs.ts";
import { say } from "./words.ts";

const STYLE = `
.versions-row { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 104px auto; }
.versions-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.versions-who { display: grid; min-width: 0; color: var(--muted-foreground); font-size: 12.5px; line-height: 1.45; }
.versions-end { display: flex; justify-content: flex-end; }
@container console-tab (max-width: 700px) {
  .versions-row { grid-template-columns: minmax(0, 1fr) auto; }
  .versions-who { grid-column: 1; grid-row: 2; }
}
`;

export function Plugins({ ready }: { ready: boolean }): ReactNode {
  const { answer: list, error, load } = useAsked(ready, approvedPlugins);
  const [approving, setApproving] = useState(false);
  const [withdrawing, setWithdrawing] = useState<ApprovedPlugin>();
  const add = (
    <Button variant="primary" icon="plus" onClick={() => setApproving(true)}>
      {say("approveVersion")}
    </Button>
  );
  return (
    <div className="console-tab">
      <style href="console-plugins" precedence="pairz">{STYLE}</style>
      <ConsoleList
        rows={list}
        error={error}
        load={() => void load()}
        count={(all) => say("versionsCount", { count: all.length })}
        add={add}
        height={56}
        empty={{
          icon: "shield",
          title: say("noVersions"),
          about: say("noVersionsAbout"),
          action: add,
        }}
      >
        {(version) => (
          <VersionRow
            key={version.hash}
            version={version}
            onWithdraw={() => setWithdrawing(version)}
          />
        )}
      </ConsoleList>
      <ApproveVersion
        open={approving}
        close={() => setApproving(false)}
        onDone={() => {
          setApproving(false);
          void load();
        }}
      />
      <WithdrawVersion
        version={withdrawing}
        close={() => setWithdrawing(undefined)}
        onDone={() => {
          setWithdrawing(undefined);
          void load();
        }}
      />
    </div>
  );
}

export function VersionRow(
  { version, onWithdraw }: { version: ApprovedPlugin; onWithdraw(): void },
): ReactNode {
  return (
    <li className="console-item versions-row">
      <span className="versions-what">
        <span className="console-item-name">{version.plugin} {version.version}</span>
        <span className="console-item-code">
          <code title={version.hash}>{version.hash}</code>
          <CopyButton text={version.hash} label={say("copyHash")} />
        </span>
      </span>
      <span className="versions-who">
        <span>{say.nodes("approvedBy", { who: version.by, time: <Time at={version.at} /> })}</span>
        {version.withdrawn
          ? (
            <span>
              {say.nodes("withdrawnBy", {
                who: version.withdrawnBy ?? "",
                time: <Time at={version.withdrawn} />,
              })}
            </span>
          )
          : null}
      </span>
      <span>
        {version.withdrawn
          ? <Badge>{say("versionWithdrawn")}</Badge>
          : <Badge tone="success">{say("versionApproved")}</Badge>}
      </span>
      <span className="versions-end">
        {version.withdrawn
          ? null
          : <Button size="sm" onClick={onWithdraw}>{say("withdrawApproval")}</Button>}
      </span>
    </li>
  );
}

const EMPTY: ExactPlugin = { plugin: "", version: "", hash: "" };

export function ApproveVersion(
  { open, close, onDone }: { open: boolean; close(): void; onDone(): void },
): ReactNode {
  const [form, setForm] = useState(EMPTY);
  const { busy, error, act } = useAct(open);
  useEffect(() => {
    if (open) setForm(EMPTY);
  }, [open]);
  const asked = {
    plugin: form.plugin.trim(),
    version: form.version.trim(),
    hash: form.hash.trim(),
  };
  const set = (field: keyof ExactPlugin) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [field]: event.target.value }));
  return (
    <FormDialog
      open={open}
      close={close}
      title={say("approveVersion")}
      description={say("approveAbout")}
      label={say("approve")}
      ready={!!(asked.plugin && asked.version && asked.hash)}
      busy={busy}
      error={error}
      onSubmit={() => void act(() => approvePlugin(asked), onDone)}
    >
      <div className="console-two">
        <Field label={say("pluginName")}>
          {(control) => (
            <Input
              {...control}
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              value={form.plugin}
              onChange={set("plugin")}
            />
          )}
        </Field>
        <Field label={say("version")}>
          {(control) => (
            <Input
              {...control}
              spellCheck={false}
              value={form.version}
              onChange={set("version")}
            />
          )}
        </Field>
      </div>
      <Field label={say("contentHash")} hint={say("contentHashHint")}>
        {(control) => (
          <Input
            {...control}
            className="console-mono"
            autoCapitalize="none"
            spellCheck={false}
            value={form.hash}
            onChange={set("hash")}
          />
        )}
      </Field>
    </FormDialog>
  );
}

export function WithdrawVersion(
  { version, close, onDone }: { version?: ApprovedPlugin; close(): void; onDone(): void },
): ReactNode {
  const { busy, error, act } = useAct(version);
  return (
    <Dialog
      open={!!version}
      onClose={close}
      size="sm"
      title={version
        ? say("withdrawTitle", { plugin: version.plugin, version: version.version })
        : ""}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="destructive"
            loading={busy}
            onClick={() => version && void act(() => withdrawPlugin(version.hash), onDone)}
          >
            {say("withdrawApproval")}
          </Button>
        </>
      }
    >
      <p className="console-text">{say("withdrawAbout")}</p>
      <Failed error={error} />
    </Dialog>
  );
}
