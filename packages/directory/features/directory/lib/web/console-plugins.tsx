/**
 * Plugin versions approved to set prices, in staff's console (at
 * `/console?tab=plugins`): each exact version, by the hash of its content, with
 * who approved it and when, newest first; approving one; and taking an
 * approval back, which stays listed with who took it back.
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
  Skeleton,
  Time,
} from "pairz/web";
import {
  type ApprovedPlugin,
  approvedPlugins,
  approvePlugin,
  type ExactPlugin,
  withdrawPlugin,
} from "./orgs.ts";
import { say } from "./words.ts";

const STYLE = `
.plugins { container: plugins / inline-size; display: grid; gap: 14px; }
.plugins-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.plugins-tools p { margin: 0; color: var(--muted-foreground); font-size: 13px; }
.plugins-list { display: grid; margin: 0; padding: 0; list-style: none; border: 1px solid var(--border);
  border-radius: var(--radius-lg); background: var(--card); overflow: hidden; }
.plugins-row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 104px auto; align-items: center;
  gap: 8px 16px; min-height: 56px; padding: 10px 14px; }
.plugins-row + .plugins-row { border-top: 1px solid var(--border); }
.plugins-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.plugins-name { overflow: hidden; font-weight: 620; text-overflow: ellipsis; white-space: nowrap; }
.plugins-hash { display: flex; align-items: center; gap: 4px; min-width: 0; }
.plugins-hash code { min-width: 0; overflow: hidden; color: var(--secondary-foreground); font-size: 12px;
  text-overflow: ellipsis; white-space: nowrap; }
.plugins-hash .pairz-copy { margin: -4px 0; }
.plugins-who { display: grid; min-width: 0; color: var(--muted-foreground); font-size: 12.5px; line-height: 1.45; }
.plugins-end { display: flex; justify-content: flex-end; }
.plugins-form { display: grid; gap: 14px; }
.plugins-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px; align-items: start; }
.plugins-text { margin: 0; color: var(--secondary-foreground); font-size: 14px; line-height: 1.55; }
@container plugins (max-width: 700px) {
  .plugins-row { grid-template-columns: minmax(0, 1fr) auto; }
  .plugins-who { grid-column: 1; grid-row: 2; }
}
@media (max-width: 480px) {
  .plugins-two { grid-template-columns: minmax(0, 1fr); }
}
`;

export function Plugins({ ready }: { ready: boolean }): ReactNode {
  const [list, setList] = useState<ApprovedPlugin[]>();
  const [error, setError] = useState<string>();
  const [approving, setApproving] = useState(false);
  const [withdrawing, setWithdrawing] = useState<ApprovedPlugin>();
  const load = async () => {
    try {
      setList(await approvedPlugins());
      setError(undefined);
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => {
    if (ready) void load();
  }, [ready]);
  const add = (
    <Button variant="primary" icon="plus" onClick={() => setApproving(true)}>
      {say("approveVersion")}
    </Button>
  );
  return (
    <div className="plugins">
      <style href="console-plugins" precedence="pairz">{STYLE}</style>
      <div className="plugins-tools">
        <p>{list ? say("versionsCount", { count: list.length }) : " "}</p>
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
          <div className="plugins-list" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} height={56} radius="sm" />)}
          </div>
        )
        : null}
      {list && !list.length
        ? (
          <EmptyState icon="shield" title={say("noVersions")} action={add}>
            {say("noVersionsAbout")}
          </EmptyState>
        )
        : null}
      {list?.length
        ? (
          <ul className="plugins-list">
            {list.map((version) => (
              <VersionRow
                key={version.hash}
                version={version}
                onWithdraw={() => setWithdrawing(version)}
              />
            ))}
          </ul>
        )
        : null}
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
    <li className="plugins-row">
      <span className="plugins-what">
        <span className="plugins-name">{version.plugin} {version.version}</span>
        <span className="plugins-hash">
          <code title={version.hash}>{version.hash}</code>
          <CopyButton text={version.hash} label={say("copyHash")} />
        </span>
      </span>
      <span className="plugins-who">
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
      <span className="plugins-end">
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setBusy(false);
    setError(undefined);
  }, [open]);
  const asked = {
    plugin: form.plugin.trim(),
    version: form.version.trim(),
    hash: form.hash.trim(),
  };
  const ready = !!(asked.plugin && asked.version && asked.hash);
  const set = (field: keyof ExactPlugin) => (event: { target: { value: string } }) =>
    setForm((now) => ({ ...now, [field]: event.target.value }));
  const go = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await approvePlugin(asked);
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
      title={say("approveVersion")}
      description={say("approveAbout")}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button variant="primary" loading={busy} disabled={!ready} onClick={() => void go()}>
            {say("approve")}
          </Button>
        </>
      }
    >
      <form className="plugins-form" onSubmit={(event) => void go(event)}>
        <div className="plugins-two">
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
        <button type="submit" hidden />
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

export function WithdrawVersion(
  { version, close, onDone }: { version?: ApprovedPlugin; close(): void; onDone(): void },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setBusy(false);
    setError(undefined);
  }, [version]);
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
            onClick={async () => {
              if (!version) return;
              setBusy(true);
              try {
                await withdrawPlugin(version.hash);
                onDone();
              } catch (e) {
                setError(message(e));
                setBusy(false);
              }
            }}
          >
            {say("withdrawApproval")}
          </Button>
        </>
      }
    >
      <p className="plugins-text">{say("withdrawAbout")}</p>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
