/**
 * Connected tools on the web: the apps a person connected (their sign-in,
 * their tools, each on or off), and a space's (the ones shared there, which
 * everyone's agents in it use). One list, two places:
 *
 * - `connected-tools`: the person's page, a tab of their Settings
 *   (`/connected-tools`): every connection of theirs, wherever it works.
 * - `mcp.space`: a space's Tools tab (spaces' `spaceTabs`): what's shared
 *   there and the person's own there; its managers connect one for everyone
 *   (a team account, or a server's key) and share or stop sharing.
 *
 * Everything goes through the feature's Actions (`mcp.here`, `mcp.connect`,
 * `mcp.authorize`, `mcp.set`, `mcp.refresh`, `mcp.disconnect`); nothing here
 * sees a token.
 */
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  CopyButton,
  Dialog,
  EmptyState,
  Field,
  Icon,
  Input,
  Menu,
  Notice,
  Page,
  Skeleton,
  Switch,
  Title,
} from "../../../../hosts/web/mod.ts";
import STYLE from "./style.css.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export type HereTool = { as: string; name?: string; title?: string; readOnly?: boolean };
export type HereRow = {
  connection: string;
  name: string;
  url: string;
  status: "signing_in" | "connected" | "needs_reconnect";
  reason?: "revoked" | "expired_no_refresh" | "changed" | "signed_out";
  /** A sentence for the person, when it needs reconnecting. */
  problem?: string;
  shared?: boolean;
  mine: boolean;
  owner?: { id: string; name?: string };
  in?: string;
  where?: string;
  tools: HereTool[];
  toolsOff?: string[];
  /** Its catalog entry, and whether the caller may edit or remove it. */
  server?: string;
  editable?: boolean;
  clientId?: string;
  /** A client secret is saved (never shown). */
  hasSecret?: boolean;
};
export type CatalogRow = {
  server: string;
  name: string;
  url: string;
  space?: string;
  status: "pending" | "approved";
  connected?: boolean;
};
export type Here = {
  connections: HereRow[];
  manage?: boolean;
  catalog?: CatalogRow[];
  /** The redirect URI to register an app's own client with. */
  callback?: string;
};
type Started = { status: string; authorize?: string; connection?: string };

/** Signs in at the server's page, when it asks: only to an https address. */
function follow(started: Started): boolean {
  if (!started.authorize) return false;
  const url = new URL(started.authorize);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("That server sent a sign-in address that isn't safe to open.");
  }
  window.location.assign(url.href);
  return true;
}

const problemOf = (error: unknown, fallback: string): string => {
  const said = (error as { message?: string })?.message;
  return said && said.length < 200 && !/^\w+Error\b/.test(said) ? said : fallback;
};

/** What a reconnect reason means, in words. */
const REASONS: Record<string, string> = {
  revoked: "access was removed on the app's side",
  expired_no_refresh: "the sign-in ended and this app can't renew it on its own",
  changed: "its address or client changed",
  signed_out: "it wants a sign-in first",
};

/** The person's page (`connected-tools`, `/connected-tools`, a tab of Settings). */
export const connectedToolsView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const title = "Connected tools";
  return (
    <Page
      title={title}
      description="Apps your agents can use for you, signed in as you. Nobody else's agents use them unless you share one with a space."
      icon="tool"
      density={ctx.hints.mode === "panel" ? "panel" : "full"}
    >
      <Title text={title} />
      <style href="mcp-client-web" precedence="pairz">{STYLE}</style>
      <Connected call={ctx.call} />
    </Page>
  );
};

/** A space's Tools tab (`mcp.space`, item `{ _id }`: the space). */
export const spaceToolsView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  if (!space) return null;
  return (
    <>
      <style href="mcp-client-web" precedence="pairz">{STYLE}</style>
      <Connected call={ctx.call} space={space} compact={ctx.hints.mode === "panel"} />
    </>
  );
};

function Connected(
  { call, space, compact }: { call: Call; space?: string; compact?: boolean },
): ReactNode {
  const [here, setHere] = useState<Here>();
  const [failed, setFailed] = useState<string>();
  const [adding, setAdding] = useState(0);
  const [outcome, setOutcome] = useState<"connected" | "failed">();
  const load = useCallback(
    () =>
      call<Here>("mcp.here", space ? { space } : {}).then(
        (found) => (setHere(found), setFailed(undefined)),
        (error) =>
          setFailed(problemOf(error, "Connected tools couldn't load. Try again in a moment.")),
      ),
    [call, space],
  );
  useEffect(() => {
    void load();
    // Back from an app's sign-in: say how it went, once.
    const url = new URL(globalThis.location?.href ?? "http://x/");
    const mcp = url.searchParams.get("mcp");
    if (mcp === "connected" || mcp === "failed") {
      setOutcome(mcp);
      url.searchParams.delete("mcp");
      globalThis.history?.replaceState(null, "", url.pathname + url.search + url.hash);
    }
  }, [load]);

  if (failed && !here) {
    return (
      <Notice
        tone="destructive"
        title="Couldn't load"
        action={<Button onClick={() => void load()}>Try again</Button>}
      >
        {failed}
      </Notice>
    );
  }
  if (!here) {
    return (
      <div className="mcp" aria-busy="true">
        <Skeleton height={72} radius="xl" />
      </div>
    );
  }
  const manage = !!here.manage;
  const rows = here.connections;
  const shared = rows.filter((r) => r.shared);
  const own = rows.filter((r) => !r.shared);
  const add = (
    <Button variant="primary" icon="plus" onClick={() => setAdding((n) => n + 1)}>
      Connect an app
    </Button>
  );
  return (
    <div className={`mcp${compact ? " mcp-compact" : ""}`}>
      {outcome === "connected"
        ? (
          <Notice tone="success" role="status" title="Connected">
            Your agents can use its tools now. Switch off any you'd rather they didn't use.
          </Notice>
        )
        : outcome === "failed"
        ? (
          <Notice tone="destructive" role="alert" title="That sign-in didn't finish">
            Nothing was connected. Try again, and choose Allow on the app's page.
          </Notice>
        )
        : null}
      {failed ? <Notice tone="warning">{failed}</Notice> : null}
      {rows.length
        ? (
          <>
            <header className="mcp-head">
              <p className="mcp-intro">
                {space
                  ? "Shared apps work for everyone here, as the account that connected them. Your own apps work only for you."
                  : "Each one works as your account. Agents ask before using a tool that changes something."}
              </p>
              {add}
            </header>
            {space && shared.length
              ? (
                <Section
                  title="Shared with this space"
                  rows={shared}
                  call={call}
                  reload={load}
                  manage={manage}
                  space={space}
                />
              )
              : null}
            <Section
              title={space ? (shared.length ? "Yours here" : undefined) : undefined}
              rows={own}
              call={call}
              reload={load}
              manage={manage}
              space={space}
            />
          </>
        )
        : (
          <EmptyState
            icon="tool"
            tone="primary"
            title={space ? "No apps in this space yet" : "Connect the apps you work in"}
            action={add}
          >
            {space
              ? manage
                ? "Connect an app here for everyone (a team account or a server key), or connect your own. Your agents use your apps; everyone's agents use the shared ones."
                : "Connect your own apps for your agents here. A manager of this space can share one with everyone."
              : "Linear, Notion, your company's tools: connect an app and your agents can look things up and get work done in it, as you. Only your turns use your sign-in."}
          </EmptyState>
        )}
      <AddDialog
        key={adding}
        open={adding > 0}
        call={call}
        space={space}
        manage={manage}
        catalog={here.catalog ?? []}
        callback={here.callback}
        onClose={() => setAdding(0)}
        onDone={() => (setAdding(0), void load())}
      />
    </div>
  );
}

function Section(
  { title, rows, call, reload, manage, space }: {
    title?: string;
    rows: HereRow[];
    call: Call;
    reload: () => Promise<unknown>;
    manage: boolean;
    space?: string;
  },
): ReactNode {
  if (!rows.length) return null;
  return (
    <section className="mcp-section" aria-label={title ?? "Your connected apps"}>
      {title ? <h3 className="mcp-section-title">{title}</h3> : null}
      <Card as="div" padding="none" className="mcp-card">
        <ul className="mcp-list">
          {rows.map((row) => (
            <Row
              key={row.connection}
              row={row}
              call={call}
              reload={reload}
              manage={manage}
              space={space}
            />
          ))}
        </ul>
      </Card>
    </section>
  );
}

function StatusBadge({ row }: { row: HereRow }): ReactNode {
  if (row.status === "connected") return <Badge tone="success">Connected</Badge>;
  if (row.status === "signing_in") return <Badge tone="warning">Waiting for sign-in</Badge>;
  return <Badge tone="destructive">Needs sign-in</Badge>;
}

function Row(
  { row, call, reload, manage, space }: {
    row: HereRow;
    call: Call;
    reload: () => Promise<unknown>;
    manage: boolean;
    space?: string;
  },
): ReactNode {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [removing, setRemoving] = useState<"disconnect" | "remove">();
  const [editing, setEditing] = useState(0);
  const off = new Set(row.toolsOff ?? []);
  const on = row.tools.filter((t) => !off.has(t.name ?? t.as)).length;
  const run = async (what: string, work: () => Promise<unknown>, fallback: string) => {
    setBusy(what);
    setProblem(undefined);
    try {
      await work();
      await reload();
    } catch (error) {
      setProblem(problemOf(error, fallback));
    } finally {
      setBusy(undefined);
    }
  };
  const reconnect = () =>
    run("reconnect", async () => {
      // Signed in: again, for the same or more access. Not (or no longer): connect
      // its server afresh, which signs in if it asks, and reads its tools if not.
      const started = row.status !== "connected" && row.server
        ? await call<Started>("mcp.connect", { server: row.server })
        : await call<Started>("mcp.authorize", { connection: row.connection });
      follow(started);
    }, "Couldn't start the sign-in. Try again.");
  const toggle = (tool: HereTool, value: boolean) => {
    const name = tool.name ?? tool.as;
    const next = new Set(off);
    value ? next.delete(name) : next.add(name);
    return run(
      `tool:${name}`,
      () => call("mcp.set", { connection: row.connection, toolsOff: [...next] }),
      "Couldn't change that tool.",
    );
  };
  const canChange = row.mine || manage;
  const menu = [
    ...(row.mine && row.status !== "signing_in"
      ? [{
        label: "Check for new tools",
        icon: "refresh" as const,
        onSelect: () =>
          void run(
            "refresh",
            () => call("mcp.refresh", { connection: row.connection }),
            "Couldn't reach the app.",
          ),
      }]
      : []),
    ...(row.mine
      ? [{ label: "Sign in again", icon: "retry" as const, onSelect: () => void reconnect() }]
      : []),
    ...(space && manage && row.mine
      ? [{
        label: row.shared ? "Stop sharing with this space" : "Share with this space",
        icon: "share" as const,
        onSelect: () =>
          void run(
            "share",
            () => call("mcp.set", { connection: row.connection, shared: !row.shared }),
            "Couldn't change sharing.",
          ),
      }]
      : []),
    ...(row.editable
      ? [{
        label: "Edit settings",
        icon: "pencil" as const,
        onSelect: () => setEditing((n) => n + 1),
      }]
      : []),
    ...(row.mine
      ? [{
        label: "Disconnect",
        icon: "signout" as const,
        onSelect: () => setRemoving("disconnect"),
      }]
      : []),
    ...(row.editable && row.server
      ? [{
        label: "Remove app",
        icon: "trash" as const,
        tone: "destructive" as const,
        onSelect: () => setRemoving("remove"),
      }]
      : []),
  ];
  const owner = !row.mine
    ? (row.owner?.name ? `Connected by ${row.owner.name}` : "Connected by a manager")
    : row.where;
  return (
    <li className="mcp-row" data-status={row.status}>
      <div className="mcp-row-main">
        <span className="mcp-mark" aria-hidden="true">
          <Icon name="server" size={18} />
        </span>
        <div className="mcp-row-text">
          <span className="mcp-row-name">
            {row.name}
            {row.shared ? <Badge tone="info">Shared</Badge> : null}
          </span>
          <span className="mcp-row-meta">
            <StatusBadge row={row} />
            {row.status === "connected"
              ? (
                <span>
                  {row.tools.length ? `${on} of ${row.tools.length} tools on` : "No tools listed"}
                </span>
              )
              : null}
            {owner ? <span>{owner}</span> : null}
          </span>
        </div>
        <div className="mcp-row-actions">
          {row.status === "connected" && row.tools.length
            ? (
              <Button
                size="sm"
                variant="ghost"
                icon="tool"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
              >
                {open ? "Hide tools" : "Tools"}
              </Button>
            )
            : null}
          {row.status !== "connected" && row.mine
            ? (
              <Button
                size="sm"
                variant="primary"
                icon="retry"
                loading={busy === "reconnect"}
                onClick={() => void reconnect()}
              >
                {row.status === "signing_in" ? "Finish sign-in" : "Sign in again"}
              </Button>
            )
            : null}
          {menu.length ? <Menu label={`More for ${row.name}`} align="end" items={menu} /> : null}
        </div>
      </div>
      {row.status === "needs_reconnect"
        ? (
          <p className="mcp-row-note">
            {row.mine && row.problem
              ? row.problem
              : row.mine
              ? `${row.name} ended this sign-in${
                row.reason && REASONS[row.reason] ? ` (${REASONS[row.reason]})` : ""
              }. Sign in again to keep using it.`
              : `${row.name} needs its account to sign in again; a manager of this space can reconnect it.`}
          </p>
        )
        : null}
      {problem ? <Notice tone="destructive" className="mcp-row-note">{problem}</Notice> : null}
      {open
        ? (
          <ul className="mcp-tools" aria-label={`${row.name}'s tools`}>
            {row.tools.map((tool) => {
              const name = tool.name ?? tool.as;
              return (
                <li key={tool.as} className="mcp-tool">
                  <div className="mcp-tool-text">
                    <span className="mcp-tool-name">{name}</span>
                    {tool.title ? <span className="mcp-tool-about">{tool.title}</span> : null}
                    {tool.readOnly
                      ? <span className="mcp-tool-kind">Reads only</span>
                      : (
                        <span className="mcp-tool-kind mcp-tool-changes">
                          Can change things · asks first
                        </span>
                      )}
                  </div>
                  <Switch
                    size="sm"
                    checked={!off.has(name)}
                    disabled={!canChange || busy === `tool:${name}`}
                    label={`${name}: let agents use it`}
                    onChange={(value) => void toggle(tool, value)}
                  />
                </li>
              );
            })}
          </ul>
        )
        : null}
      <Dialog
        open={removing === "disconnect"}
        onClose={() => setRemoving(undefined)}
        title={`Disconnect ${row.name}?`}
        description={row.shared
          ? "Everyone's agents in this space stop using it, and its sign-in is deleted. Its settings stay, so it can be signed in again any time."
          : "Your agents stop using it, and your sign-in is deleted. Its settings stay, so you can sign in again any time."}
        size="sm"
        footer={
          <>
            <Button onClick={() => setRemoving(undefined)}>Cancel</Button>
            <Button
              variant="destructive"
              loading={busy === "disconnect"}
              onClick={() =>
                void run(
                  "disconnect",
                  () => call("mcp.disconnect", { connection: row.connection }),
                  "Couldn't disconnect.",
                ).then(() => setRemoving(undefined))}
            >
              Disconnect
            </Button>
          </>
        }
      />
      <Dialog
        open={removing === "remove"}
        onClose={() => setRemoving(undefined)}
        title={`Remove ${row.name}?`}
        description={`Deletes ${row.name}'s address and saved client, and every sign-in to it${
          row.in === "@" ? "" : ", everyone's"
        }. Agents stop using it. To use it again, connect it as a new app.`}
        size="sm"
        footer={
          <>
            <Button onClick={() => setRemoving(undefined)}>Cancel</Button>
            <Button
              variant="destructive"
              loading={busy === "remove"}
              onClick={() =>
                void run(
                  "remove",
                  () => call("mcp.remove", { server: row.server }),
                  "Couldn't remove it.",
                ).then(() => setRemoving(undefined))}
            >
              Remove
            </Button>
          </>
        }
      />
      <EditDialog
        key={editing}
        open={editing > 0}
        row={row}
        call={call}
        onClose={() => setEditing(0)}
        onDone={() => (setEditing(0), void reload())}
      />
    </li>
  );
}

/** A server's settings: its address and the OAuth client it signs in with. The secret is never shown. */
function EditDialog(
  { open, row, call, onClose, onDone }: {
    open: boolean;
    row: HereRow;
    call: Call;
    onClose(): void;
    onDone(): void;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = String(form.get("url") ?? "").trim();
    const clientId = String(form.get("clientId") ?? "").trim();
    const clientSecret = String(form.get("clientSecret") ?? "").trim();
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return setProblem("That isn't a web address. It starts with https://");
    }
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
      return setProblem("Use the app's https:// address.");
    }
    setBusy(true);
    setProblem(undefined);
    try {
      await call("mcp.edit", {
        server: row.server,
        url: url.href,
        clientId,
        // Never kept here: sent once, and sealed by the server. Empty keeps the saved one.
        ...(clientSecret ? { clientSecret } : {}),
      });
      onDone();
    } catch (error) {
      setProblem(problemOf(error, "Couldn't save. Check the address."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title={`Edit ${row.name}`}
      description="Changing the address or the client signs everyone out of it, until they sign in again."
    >
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      <form className="mcp-form" onSubmit={(e) => void submit(e)}>
        <Field label="Server address" hint="The app's MCP address">
          {(control) => (
            <Input
              {...control}
              name="url"
              type="url"
              required
              defaultValue={row.url}
              inputMode="url"
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Client ID" hint="Your own OAuth client. Leave empty to let the app decide.">
          {(control) => (
            <Input
              {...control}
              name="clientId"
              maxLength={500}
              defaultValue={row.clientId ?? ""}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
        <Field
          label="Client secret"
          hint={row.hasSecret
            ? "One is saved, and never shown. Leave this empty to keep it."
            : "Kept sealed; nobody sees it again, agents included."}
        >
          {(control) => (
            <Input
              {...control}
              name="clientSecret"
              type="password"
              maxLength={2000}
              placeholder={row.hasSecret ? "Saved" : ""}
              autoComplete="new-password"
            />
          )}
        </Field>
        <div className="mcp-form-foot">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function AddDialog(
  { open, call, space, manage, catalog, callback, onClose, onDone }: {
    open: boolean;
    call: Call;
    space?: string;
    manage: boolean;
    catalog: CatalogRow[];
    callback?: string;
    onClose(): void;
    onDone(): void;
  },
): ReactNode {
  const offered = catalog.filter((c) => !c.connected);
  const [custom, setCustom] = useState(offered.length === 0);
  const [useKey, setUseKey] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [forEveryone, setForEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [note, setNote] = useState<string>();

  const start = async (input: Record<string, unknown>) => {
    setBusy(true);
    setProblem(undefined);
    try {
      const started = await call<Started>("mcp.connect", {
        ...input,
        ...(space ? { space } : {}),
        ...(space && forEveryone ? { shared: true } : {}),
      });
      if (started.status === "pending") {
        setNote(
          "Your organization approves new apps first. It's waiting for an admin; you'll be able to connect it once they say yes.",
        );
        return;
      }
      if (!follow(started)) onDone();
    } catch (error) {
      const said = problemOf(
        error,
        "Couldn't connect. Check the address, and that it's an MCP server.",
      );
      // An app that registers no clients by itself (Google's): it needs one of yours.
      if (/registers no clients/.test(said)) {
        setAdvanced(true);
        setProblem(
          "This app registers no outside apps by itself. Create an OAuth client in the app's developer console, then give its client ID and secret under Advanced.",
        );
      } else setProblem(said);
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = String(form.get("url") ?? "").trim();
    const token = String(form.get("token") ?? "").trim();
    const clientId = String(form.get("clientId") ?? "").trim();
    const clientSecret = String(form.get("clientSecret") ?? "").trim();
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return setProblem("That isn't a web address. It starts with https://");
    }
    // The server decides what it reaches; here, only https (or this machine, for a local server).
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
      return setProblem("Use the app's https:// address.");
    }
    const typed = String(form.get("name") ?? "").trim();
    const name = (typed || url.hostname.replace(/^(mcp|api|www)\./, "").split(".")[0])
      .toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^[^a-z]+/, "").slice(0, 24) || "app";
    void start({
      url: url.href,
      name,
      ...(useKey && token ? { token } : {}),
      // Never kept here: sent once, and sealed by the server.
      ...(!useKey && clientId ? { clientId, ...(clientSecret ? { clientSecret } : {}) } : {}),
    });
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title="Connect an app"
      description={space && forEveryone
        ? "Everyone's agents in this space will use it as the account you connect. Use a team or bot account, not your own."
        : "You'll sign in on the app's own page. Compass never sees your password."}
    >
      {note ? <Notice tone="info">{note}</Notice> : null}
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      {!custom && offered.length
        ? (
          <div className="mcp-pick">
            <ul className="mcp-catalog">
              {offered.map((entry) => (
                <li key={entry.server}>
                  <button
                    type="button"
                    className="mcp-catalog-item"
                    disabled={busy}
                    onClick={() => void start({ server: entry.server })}
                  >
                    <span className="mcp-mark" aria-hidden="true">
                      <Icon name="server" size={18} />
                    </span>
                    <span className="mcp-catalog-text">
                      <span className="mcp-row-name">{entry.name}</span>
                      <span className="mcp-row-meta">
                        {entry.status === "pending"
                          ? "Waiting for approval"
                          : new URL(entry.url).host}
                      </span>
                    </span>
                    <Icon name="chevron" size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="ghost" icon="plus" onClick={() => setCustom(true)}>
              Another app, by its address
            </Button>
          </div>
        )
        : (
          <form className="mcp-form" onSubmit={submit}>
            <Field
              label="Server address"
              hint="The app's MCP address, like https://mcp.linear.app/mcp"
            >
              {(control) => (
                <Input
                  {...control}
                  name="url"
                  type="url"
                  required
                  placeholder="https://"
                  autoFocus
                  inputMode="url"
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="Name" hint="How you and your agents will call it. Optional.">
              {(control) => (
                <Input
                  {...control}
                  name="name"
                  maxLength={24}
                  placeholder="linear"
                  autoComplete="off"
                />
              )}
            </Field>
            <Checkbox
              checked={useKey}
              onChange={(e) => setUseKey(e.currentTarget.checked)}
              label="It uses an API key instead of a sign-in"
            />
            {useKey
              ? (
                <Field label="API key" hint="Kept sealed; nobody sees it again, agents included.">
                  {(control) => (
                    <Input {...control} name="token" type="password" required autoComplete="off" />
                  )}
                </Field>
              )
              : (
                <details
                  className="mcp-advanced"
                  open={advanced}
                  onToggle={(e) => setAdvanced(e.currentTarget.open)}
                >
                  <summary>
                    <Icon name="chevron" size={14} className="mcp-advanced-chevron" />
                    Advanced: your own OAuth client
                  </summary>
                  <div className="mcp-advanced-body">
                    <p>
                      For an app that registers no outside apps by itself, like Google Workspace.
                      Create an OAuth client (a web application) in its developer console, with this
                      redirect URI:
                    </p>
                    {callback
                      ? (
                        <p className="mcp-callback">
                          <code>{callback}</code>
                          <CopyButton text={callback} label="Copy" />
                        </p>
                      )
                      : null}
                    <Field label="Client ID" hint="Optional. Leave empty to let the app decide.">
                      {(control) => (
                        <Input
                          {...control}
                          name="clientId"
                          maxLength={500}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      )}
                    </Field>
                    <Field
                      label="Client secret"
                      hint="Kept sealed; nobody sees it again, agents included."
                    >
                      {(control) => (
                        <Input
                          {...control}
                          name="clientSecret"
                          type="password"
                          maxLength={2000}
                          autoComplete="off"
                        />
                      )}
                    </Field>
                  </div>
                </details>
              )}
            {space && manage
              ? (
                <Checkbox
                  checked={forEveryone}
                  onChange={(e) => setForEveryone(e.currentTarget.checked)}
                  label="Share it with everyone in this space"
                />
              )
              : null}
            <div className="mcp-form-foot">
              {offered.length
                ? <Button variant="ghost" onClick={() => setCustom(false)}>Back</Button>
                : <span />}
              <Button type="submit" variant="primary" loading={busy}>
                {useKey ? "Connect" : "Continue to sign in"}
              </Button>
            </div>
          </form>
        )}
    </Dialog>
  );
}
