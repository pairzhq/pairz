/**
 * Integrations on the web: one list for every place, and one screen per
 * integration. Every row says where it stands for the person reading it, by
 * the one rule (lib/status.ts, through `mcp.here`): what needs them first,
 * then what's ready (and as whom), then what waits on someone else; and who
 * sees it. It's a place's Plugins → Integrations (`mcp.place`):
 *
 * - A space's: what it sees; who manages it installs there.
 * - One's Personal space's: their own accounts, which go with them wherever
 *   they work, connected by their address; and what all spaces see.
 * - The org's: what every space its reader is in sees; its owners and admins
 *   install for all of them, choose whether spaces install their own, and
 *   approve what waits (lib/web/org.tsx).
 *
 * A row opens its integration's own screen in place (`?item=`, the web
 * shell's items: the page draws Back to the list above it): its tools, each
 * with a switch, what the person lets agents do with it without asking
 * (allowed.tsx), and what may be done with it. Everything goes through the
 * feature's Actions; nothing here sees a token.
 */
import { type ReactNode, useState } from "react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  Input,
  Menu,
  type MenuItem,
  Notice,
  Skeleton,
  Switch,
  useConfirm,
} from "../../../../hosts/web/mod.ts";
import { ItemLink, useItems } from "../../../../hosts/web/mod.ts";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { only, ORG, PERSONAL } from "../../../spaces/contract.ts";
import { SeenBy, SeenTag } from "../../../spaces/contract.web.ts";
import type { McpIntegration } from "../../contract.ts";
import { Allowed } from "./allowed.tsx";
import { InstallDialog, KeyDialog, SetupDialog } from "./dialogs.tsx";
import { OrgPolicy } from "./org.tsx";
import {
  type Call,
  follow,
  type Here,
  type HereRow,
  type HereTool,
  idOf,
  modeText,
  problemOf,
  reasonOf,
  type Started,
  stateOf,
  useHere,
  useOutcome,
} from "./here.ts";
import { say } from "./words.ts";

/** Where a list is: a space's (`personal`: one's own), or the org's (`*`). */
export type Place = { in: string; personal?: boolean };

/** Past this many, a search shows. */
const SEARCHED = 8;

/** The rows a place lists, from `mcp.here`'s: the person's own, only in their Personal space. */
const rowsOf = (here: Here, place: Place): McpIntegration[] =>
  here.integrations.filter((row) =>
    place.personal || !(only(row.in)?.startsWith(`${PERSONAL}:`) && only(row.in) !== place.in)
  );

/** A place's list, or (with `item`) one integration's screen. */
export function Integrations(
  { ctx, place, picked, item, compact }: {
    ctx: ViewContext<ReactNode>;
    place: Place;
    /** On the org's page, the one space whose are listed. */
    picked?: string;
    item?: string;
    compact?: boolean;
  },
): ReactNode {
  const call: Call = ctx.call;
  const org = place.in === ORG;
  const here_ = picked ?? place.in;
  const { here, failed, load } = useHere(call, here_);
  const outcome = useOutcome();
  const [installing, setInstalling] = useState(0);
  const [note, setNote] = useState<string>();
  const [words, setWords] = useState("");
  const className = `mcp${compact ? " mcp-compact" : ""}`;

  if (failed && !here) {
    return (
      <Notice
        tone="destructive"
        title={say("couldntLoad")}
        action={<Button onClick={() => void load()}>{say("tryAgain")}</Button>}
      >
        {failed}
      </Notice>
    );
  }
  if (!here) {
    return (
      <div className={className} aria-busy="true">
        {[0, 1, 2].map((i) => <Skeleton key={i} height={compact ? 56 : 68} radius="lg" />)}
      </div>
    );
  }
  const rows = rowsOf(here, place);
  const shown = item ? rows.find((row) => idOf(row) === item) : undefined;
  if (item) {
    return (
      <div className={className}>
        {shown
          ? (
            <Integration
              row={shown}
              conn={here.connections.find((c) => c.connection === shown.connection)}
              ctx={ctx}
              reload={load}
              callback={here.callback}
            />
          )
          : <Notice tone="warning">{say("notFound")}</Notice>}
      </div>
    );
  }
  const install = org ? !!here.admin : !!here.manage;
  const addLabel = org
    ? say("installForEveryone")
    : place.personal
    ? say("connectApp")
    : say("install");
  const add = install
    ? (
      <Button variant="primary" icon="plus" onClick={() => setInstalling((n) => n + 1)}>
        {addLabel}
      </Button>
    )
    : null;
  const needle = words.trim().toLowerCase();
  const found = needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  const intro = org ? say("orgIntro") : place.personal ? say("mineIntro") : say("spaceIntro");
  return (
    <div className={className}>
      {outcome === "connected"
        ? (
          <Notice tone="success" role="status" title={say("connected")}>
            {say("connectedNote")}
          </Notice>
        )
        : outcome === "failed"
        ? (
          <Notice tone="destructive" role="alert" title={say("signInFailed")}>
            {say("signInFailedNote")}
          </Notice>
        )
        : null}
      {note ? <Notice tone="info" role="status">{note}</Notice> : null}
      {failed ? <Notice tone="warning">{failed}</Notice> : null}
      {rows.length
        ? (
          <>
            <header className="mcp-head">
              <p className="mcp-intro">{intro}</p>
              {add}
            </header>
            {rows.length > SEARCHED
              ? (
                <Input
                  type="search"
                  value={words}
                  onChange={(event) => setWords(event.currentTarget.value)}
                  placeholder={say("search")}
                  aria-label={say("search")}
                />
              )
              : null}
            {found.length
              ? (
                <Card as="div" padding="none" className="mcp-card">
                  <ul className="mcp-list" aria-label={say("integrations")}>
                    {found.map((row) => (
                      <Row
                        key={idOf(row)}
                        row={row}
                        conn={here.connections.find((c) => c.connection === row.connection)}
                        ctx={ctx}
                        reload={load}
                        callback={here.callback}
                        here={here_}
                        onPending={() => setNote(say("pendingNote"))}
                      />
                    ))}
                  </ul>
                </Card>
              )
              : <p className="mcp-intro">{say("noMatch", { words })}</p>}
          </>
        )
        : (
          <EmptyState
            icon="tool"
            tone="primary"
            title={org
              ? say("emptyOrgTitle")
              : place.personal
              ? say("emptyMineTitle")
              : say("emptySpaceTitle")}
            action={add}
          >
            {org
              ? install ? say("emptyOrgAdmin") : say("emptyOrgMember")
              : place.personal
              ? say("emptyMine")
              : install
              ? say("emptySpaceManager")
              : say("emptySpaceMember")}
          </EmptyState>
        )}
      {org && here.admin ? <OrgPolicy ctx={ctx} /> : null}
      <InstallDialog
        key={installing}
        open={installing > 0}
        call={call}
        place={place}
        callback={here.callback}
        onClose={() => setInstalling(0)}
        onDone={(said) => (setInstalling(0), setNote(said), void load())}
      />
    </div>
  );
}

/** What a row or a screen does for its integration: connect, turn on, sign in again, set up. */
function useActs(
  row: McpIntegration,
  conn: HereRow | undefined,
  call: Call,
  reload: () => Promise<unknown>,
) {
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setProblem(undefined);
    try {
      await work();
      await reload();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(undefined);
    }
  };
  /** Connects it (or turns it on, or signs in again): `pending` when it waits for the org's yes. */
  const connect = (onPending?: () => void) =>
    run("connect", async () => {
      // Nobody signs in to it: who installed it checks it again, which turns it back on.
      if (row.mode === "none") return void await call("mcp.refresh", { server: row.server });
      const started = row.server && conn?.status !== "connected"
        ? await call<Started>("mcp.connect", { server: row.server })
        : await call<Started>("mcp.authorize", { connection: row.connection });
      if (started.status === "pending") onPending?.();
      else follow(started);
    });
  // One that takes a key asks for it first, and signs in only if they'd rather.
  const [keying, setKeying] = useState<{ onPending?(): void }>();
  const keyDialog = keying
    ? (
      <KeyDialog
        row={row}
        call={call}
        onSignIn={() => (setKeying(undefined), void connect(keying.onPending))}
        onClose={() => setKeying(undefined)}
        onDone={() => (setKeying(undefined), void reload())}
      />
    )
    : null;
  const begin = (onPending?: () => void) =>
    row.header && row.server ? setKeying({ onPending }) : void connect(onPending);
  return { busy, problem, run, connect: begin, keyDialog };
}

/** The one action a row offers for where it stands, if any. */
function primaryOf(row: McpIntegration, conn: HereRow | undefined): string | undefined {
  if (row.state === "needs_setup") return say("setUp");
  if (row.state !== "needs_you") return undefined;
  if (conn?.status === "signing_in") return say("finishSignIn");
  if (conn && conn.status !== "connected") return say("signInAgain");
  return row.mode === "none"
    ? say("turnOn")
    : row.mode === "space"
    ? say("connectForSpace")
    : say("connect");
}

function Row(
  { row, conn, ctx, reload, callback, here, onPending }: {
    row: McpIntegration;
    conn?: HereRow;
    ctx: ViewContext<ReactNode>;
    reload: () => Promise<unknown>;
    callback?: string;
    /** The place whose list it's in. */
    here: string;
    onPending(): void;
  },
): ReactNode {
  const call: Call = ctx.call;
  const { busy, problem, connect, keyDialog } = useActs(row, conn, call, reload);
  const [setting, setSetting] = useState(0);
  const reconnect = !!conn && conn.status === "needs_reconnect" && row.state === "needs_you";
  const state = stateOf(row, reconnect);
  const action = primaryOf(row, conn);
  const off = new Set(conn?.toolsOff ?? []);
  const tools = conn?.status === "connected" && row.state === "ready" ? conn.tools : undefined;
  return (
    <li className="mcp-row" data-state={row.state}>
      <div className="mcp-row-main">
        <span className="mcp-mark" aria-hidden="true">
          <Icon name="server" size={18} />
        </span>
        <div className="mcp-row-text">
          <ItemLink
            item={idOf(row)}
            className="mcp-row-name"
            label={say("open", { name: row.name })}
          >
            {row.name}
          </ItemLink>
          <span className="mcp-row-meta">
            <Badge tone={state.tone}>{state.text}</Badge>
            <SeenTag ctx={ctx} value={row.in} here={here} />
            {tools
              ? (
                <span>
                  {tools.length
                    ? say("toolsOn", {
                      on: tools.filter((t) => !off.has(t.name ?? t.as)).length,
                      count: tools.length,
                    })
                    : say("noTools")}
                </span>
              )
              : <span>{modeText(row.mode)}</span>}
          </span>
        </div>
        <div className="mcp-row-actions">
          {action
            ? (
              <Button
                size="sm"
                variant="primary"
                loading={busy === "connect"}
                onClick={() =>
                  row.state === "needs_setup" ? setSetting((n) => n + 1) : connect(onPending)}
              >
                {action}
              </Button>
            )
            : null}
          <ItemLink
            item={idOf(row)}
            className="mcp-row-open"
            label={say("open", { name: row.name })}
          >
            <Icon name="chevron" size={16} />
          </ItemLink>
        </div>
      </div>
      {problem ? <Notice tone="destructive" className="mcp-row-note">{problem}</Notice> : null}
      {keyDialog}
      <SetupDialog
        key={setting}
        open={setting > 0}
        row={row}
        call={call}
        callback={callback}
        onClose={() => setSetting(0)}
        onDone={() => (setSetting(0), void reload())}
      />
    </li>
  );
}

/** One integration's screen: where it stands, how it's used, its tools, and what may be done. */
function Integration(
  { row, conn, ctx, reload, callback }: {
    row: McpIntegration;
    conn?: HereRow;
    ctx: ViewContext<ReactNode>;
    reload: () => Promise<unknown>;
    callback?: string;
  },
): ReactNode {
  const call: Call = ctx.call;
  const { busy, problem, run, connect, keyDialog } = useActs(row, conn, call, reload);
  const [note, setNote] = useState<string>();
  const [setting, setSetting] = useState(0);
  const [dialog, confirm] = useConfirm();
  const items = useItems();
  const disconnect = () =>
    confirm({
      title: say("disconnectTitle", { name: row.name }),
      message: conn?.shared ? say("disconnectShared") : say("disconnectMine"),
      confirmLabel: say("disconnect"),
      danger: true,
      onConfirm: () => call("mcp.disconnect", { connection: conn!.connection }).then(reload),
    });
  const uninstall = () =>
    confirm({
      title: say("uninstallTitle", { name: row.name }),
      message: say("uninstallNote"),
      confirmLabel: say("uninstall"),
      danger: true,
      onConfirm: () => call("mcp.remove", { server: row.server }).then(() => items.back()),
    });
  const reconnect = !!conn && conn.status === "needs_reconnect";
  const state = stateOf(row, reconnect && row.state === "needs_you");
  const action = primaryOf(row, conn);
  const mine = !!conn?.mine;
  const off = new Set(conn?.toolsOff ?? []);
  const toggle = (tool: HereTool, value: boolean) => {
    const name = tool.name ?? tool.as;
    const next = new Set(off);
    value ? next.delete(name) : next.add(name);
    return run(
      `tool:${name}`,
      () => call("mcp.set", { connection: conn!.connection, toolsOff: [...next] }),
    );
  };
  const menu: MenuItem[] = [
    ...(mine && conn.status === "connected"
      ? [{
        label: say("checkTools"),
        icon: "refresh" as const,
        onSelect: () =>
          void run("refresh", () => call("mcp.refresh", { connection: conn.connection })),
      }]
      : []),
    ...(row.manage && row.server && row.mode === "none"
      ? [{
        label: say("checkTools"),
        icon: "refresh" as const,
        onSelect: () => void run("refresh", () => call("mcp.refresh", { server: row.server })),
      }]
      : []),
    ...(mine && row.mode !== "none"
      ? [{ label: say("signInAgain"), icon: "retry" as const, onSelect: () => connect() }]
      : []),
    ...(row.manage && row.server && row.mode !== "none"
      ? [{
        label: say("editSetup"),
        icon: "pencil" as const,
        onSelect: () => setSetting((n) => n + 1),
      }]
      : []),
    ...(mine
      ? [{ label: say("disconnect"), icon: "signout" as const, onSelect: () => void disconnect() }]
      : []),
    ...(row.manage && row.server
      ? [{
        label: say("uninstall"),
        icon: "trash" as const,
        tone: "destructive" as const,
        onSelect: () => void uninstall(),
      }]
      : []),
  ];
  const why = conn && reconnect ? reasonOf(conn) : undefined;
  return (
    <section className="mcp-item" aria-label={row.name}>
      <header className="mcp-item-head">
        <span className="mcp-mark" aria-hidden="true">
          <Icon name="server" size={20} />
        </span>
        <div className="mcp-row-text">
          <h2 className="mcp-item-name">{row.name}</h2>
          <span className="mcp-row-meta">
            <Badge tone={state.tone}>{state.text}</Badge>
            <span>{modeText(row.mode)}</span>
          </span>
        </div>
        <div className="mcp-row-actions">
          {row.server
            ? (
              <SeenBy
                ctx={ctx}
                on="mcpServer"
                id={row.server}
                name={row.name}
                value={row.in}
                about={() => Promise.resolve(say("seenAbout"))}
              />
            )
            : null}
          {action
            ? (
              <Button
                variant="primary"
                loading={busy === "connect"}
                onClick={() =>
                  row.state === "needs_setup"
                    ? setSetting((n) => n + 1)
                    : connect(() => setNote(say("pendingNote")))}
              >
                {action}
              </Button>
            )
            : null}
          {menu.length
            ? <Menu label={say("moreFor", { name: row.name })} align="end" items={menu} />
            : null}
        </div>
      </header>
      {note ? <Notice tone="info" role="status">{note}</Notice> : null}
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      {keyDialog}
      {why ? <Notice tone="warning">{why}</Notice> : null}
      {row.state === "needs_setup"
        ? <Notice tone="warning">{say("needsSetupNote")}</Notice>
        : row.state === "waiting"
        ? (
          <Notice tone="info">
            {row.waitingOn === "admin" ? say("waitingAdminNote") : say("waitingManagerNote")}
          </Notice>
        )
        : null}
      <dl className="mcp-facts">
        <dt>{say("howUsed")}</dt>
        <dd>
          {row.mode === "space"
            ? say("modeSpaceLets")
            : row.mode === "none"
            ? say("modeNoneLets")
            : say("modeEachLets")}
        </dd>
        {row.as ? <dt>{say("account")}</dt> : null}
        {row.as ? <dd>{row.as.name}</dd> : null}
        <dt>{say("address")}</dt>
        <dd className="mcp-facts-url">{row.url}</dd>
      </dl>
      {conn?.status === "connected" && conn.tools.length
        ? (
          <Card as="div" padding="none">
            <h3 className="mcp-section-title mcp-tools-title">{say("tools")}</h3>
            <ul className="mcp-tools" aria-label={say("tools")}>
              {conn.tools.map((tool) => {
                const name = tool.name ?? tool.as;
                return (
                  <li key={tool.as} className="mcp-tool">
                    <div className="mcp-tool-text">
                      <span className="mcp-tool-name">{name}</span>
                      {tool.title ? <span className="mcp-tool-about">{tool.title}</span> : null}
                      {tool.readOnly
                        ? <span className="mcp-tool-kind">{say("readsOnly")}</span>
                        : (
                          <span className="mcp-tool-kind mcp-tool-changes">
                            {say("changesThings")}
                          </span>
                        )}
                    </div>
                    <Switch
                      size="sm"
                      checked={!off.has(name)}
                      disabled={!mine || busy === `tool:${name}`}
                      label={say("toolUse", { name })}
                      onChange={(value) => void toggle(tool, value)}
                    />
                  </li>
                );
              })}
            </ul>
          </Card>
        )
        : null}
      <Allowed allowed={row.allowed} call={call} reload={reload} />
      <SetupDialog
        key={setting}
        open={setting > 0}
        row={row}
        call={call}
        callback={callback}
        onClose={() => setSetting(0)}
        onDone={() => (setSetting(0), void reload())}
      />
      {dialog}
    </section>
  );
}
