/**
 * Plugins from outside, on the web. In a space, those who manage it bring
 * one by its address and see what waits; on the org's page, its owners and
 * admins see all that waits for their yes. One's own screen shows it whole
 * before that yes: every text its agents will read, where it's from, what it
 * reaches and what was left out, and beside an approved one, what's
 * different. The yes is for the copy that's on the screen: another that came
 * meanwhile is refused, and shown. Every word of it is somebody else's, so
 * it's drawn as text, never as a page.
 */
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  CodeBlock,
  type CodePart,
  ConfirmDialog,
  Field,
  Icon,
  Input,
  ItemLink,
  Notice,
  Skeleton,
  useItems,
} from "pairz/web";
import { ORG } from "pairz/features/spaces/contract";
import { formatList } from "pairz/web/words";
import type {
  ImportChange,
  Imported,
  ImportLeft,
  ImportListed,
  ImportRead,
} from "../../contract.ts";
import { type Call, wordsOf } from "./load.ts";
import { say } from "./words.ts";

/** An import's item in the list's place (`?item=`), beside the plugins'. */
const ITEM = "outside:";
export const itemOf = (id: string): string => `${ITEM}${id}`;
export const importIn = (item: string): string | undefined =>
  item.startsWith(ITEM) ? item.slice(ITEM.length) : undefined;

type Answer = { on: boolean; approves: boolean; imports: ImportListed[] };

/** What was brought to a space, and bringing more; on the org's page, all that waits. */
export function Brought({ call, space }: { call: Call; space: string }): ReactNode {
  const [answer, setAnswer] = useState<Answer>();
  const org = space === ORG;
  useEffect(() => {
    let here = true;
    // Who may see none of it gets none of it.
    call<Answer>("plugin.imports", org ? {} : { space })
      .then((now) => here && setAnswer(now), () => {});
    return () => void (here = false);
  }, [call, space]);
  const imports = answer?.imports ?? [];
  if (!answer?.on || org && !imports.length) return null;
  return (
    <BroughtList imports={imports} org={org}>
      {org ? null : <Bring call={call} space={space} />}
    </BroughtList>
  );
}

const stateOf = (one: Pick<ImportListed, "state" | "gone">) =>
  one.gone
    ? { tone: "destructive" as const, words: say("takenDown") }
    : one.state === "approved"
    ? { tone: "success" as const, words: say("approved") }
    : { tone: "warning" as const, words: say(one.state === "newer" ? "waitsNewer" : "waitsFor") };

const by = ({ byName, where }: Pick<ImportListed, "byName" | "where">) =>
  byName ? say("broughtBy", { name: byName, space: where }) : say("foundFor", { space: where });

/** The list, as it's drawn. */
export function BroughtList(
  { imports, org, children }: { imports: ImportListed[]; org: boolean; children?: ReactNode },
): ReactNode {
  const title = say(org ? "outsideOrg" : "outside");
  return (
    <section className="plugins-section" aria-label={title}>
      <h3>{title}</h3>
      <p className="plugins-about">{say(org ? "outsideOrgNote" : "outsideNote")}</p>
      {children}
      {imports.length
        ? (
          <Card as="div" padding="none">
            <ul className="plugins-list" aria-label={title}>
              {imports.map((one) => {
                const { tone, words } = stateOf(one);
                return (
                  <li key={one.import} className="plugins-row">
                    <Icon name="globe" size={16} />
                    <div className="plugins-text">
                      <ItemLink
                        item={itemOf(one.import)}
                        className="plugins-name"
                        label={say("open", { name: one.title })}
                      >
                        {one.title}
                      </ItemLink>
                      <span className="plugins-meta">
                        <Badge tone={tone}>{words}</Badge>
                        <span>{by(one)}</span>
                      </span>
                      {one.problem ? <p className="plugins-about">{one.problem}</p> : null}
                    </div>
                    <Icon name="chevron" size={16} />
                  </li>
                );
              })}
            </ul>
          </Card>
        )
        : null}
    </section>
  );
}

type Server = { name: string; title?: string; description?: string; url: string };

/** Bringing one by its address, or finding a server by words; brought, its screen opens. */
export function Bring({ call, space }: { call: Call; space: string }): ReactNode {
  const items = useItems();
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [servers, setServers] = useState<Server[]>();
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setProblem(undefined);
    try {
      await work();
    } catch (error) {
      setProblem(wordsOf(error));
    } finally {
      setBusy(undefined);
    }
  };
  const bring = async (address: string) => {
    const made = await call<{ import: string }>("plugin.import", { address, space });
    items.open(itemOf(made.import));
  };
  const find = async (words: string) => {
    setServers(undefined);
    setServers((await call<{ servers: Server[] }>("plugin.search", { words, space })).servers);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("address") as HTMLInputElement | null;
    const typed = field?.value.trim();
    // Every address, and every server's name, has a slash; words have none.
    if (typed) void run("", () => typed.includes("/") ? bring(typed) : find(typed));
  };
  return (
    <>
      <form className="plugins-bring" onSubmit={submit}>
        <Field label={say("outsideAddress")} hint={say("outsideHint")}>
          {(control) => (
            <Input
              {...control}
              name="address"
              required
              maxLength={1000}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
        <Button type="submit" loading={busy === ""} disabled={busy !== undefined}>
          {say("bringOrFind")}
        </Button>
      </form>
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      {servers
        ? (
          <ServersFound
            servers={servers}
            {...(busy ? { busy } : {})}
            onBring={(name) => void run(name, () => bring(name))}
          />
        )
        : null}
    </>
  );
}

/** What a search of the registry found, as it's drawn: each with where it is, whoever it says it's from. */
export function ServersFound(
  { servers, busy, onBring }: {
    servers: Server[];
    busy?: string;
    onBring(name: string): void;
  },
): ReactNode {
  if (!servers.length) return <p className="plugins-about" role="status">{say("foundNone")}</p>;
  return (
    <Card as="div" padding="none">
      <ul className="plugins-list" aria-label={say("foundServers")}>
        {servers.map(({ name, title, description, url }) => (
          <li key={name} className="plugins-row">
            <Icon name="server" size={16} />
            <div className="plugins-text">
              <span className="plugins-name">{title || name}</span>
              <span className="plugins-kind">{name} · {url}</span>
              {description ? <p className="plugins-about">{description}</p> : null}
            </div>
            <Button
              size="sm"
              aria-label={say("bringNamed", { name })}
              loading={busy === name}
              disabled={busy !== undefined}
              onClick={() => onBring(name)}
            >
              {say("bring")}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** One brought from outside, by its import's id. */
export function ImportScreen({ call, id }: { call: Call; id: string }): ReactNode {
  const [answer, setAnswer] = useState<Imported>();
  const [failed, setFailed] = useState<string>();
  const [said, setSaid] = useState<{ words: string; bad?: true }>();
  const [busy, setBusy] = useState<string>();
  const [asking, setAsking] = useState(false);
  const items = useItems();
  const load = useCallback(
    () =>
      call<Imported>("plugin.imported", { import: id }).then(
        (now) => (setAnswer(now), setFailed(undefined)),
        (error) => setFailed(wordsOf(error)),
      ),
    [call, id],
  );
  useEffect(() => void load(), [load]);
  if (!answer) {
    return failed
      ? <Notice tone="destructive">{failed}</Notice>
      : <Skeleton height={120} radius="lg" />;
  }
  /** Runs one, `named` while it does, and shows what's there after, whether it worked or not. */
  const run = (named: string, work: () => Promise<string | undefined>) => {
    setBusy(named);
    setSaid(undefined);
    void work().then(
      (words) => words && setSaid({ words }),
      (error) => setSaid({ words: wordsOf(error), bad: true }),
    ).then(load).finally(() => setBusy(undefined));
  };
  const copy = (answer.waiting ?? answer.approved)!;
  return (
    <>
      <ImportShown
        // Another copy is another screen: what was chosen for the last one isn't for this one.
        key={`${copy.digest}:${answer.approved?.picks.times ?? 0}`}
        shown={answer}
        {...(busy ? { busy } : {})}
        {...(said ? { said } : {})}
        look={(integration) => call("plugin.tools", { import: id, integration })}
        onApprove={(picks) =>
          run("approve", async () => {
            await call("plugin.approve", { import: id, digest: copy.digest, ...picks });
            return undefined;
          })}
        onRefuse={() => setAsking(true)}
        onCheck={() =>
          run("check", async () => {
            const now = await call<{ state: string; problem?: string; gone?: string }>(
              "plugin.check",
              { import: id },
            );
            return now.state === "approved" && !now.problem && !now.gone
              ? say("nothingNewer")
              : undefined;
          })}
      />
      {asking
        ? (
          <ConfirmDialog
            title={say("refuseTitle", { name: answer.title })}
            message={say("refuseNote")}
            confirmLabel={say(answer.waiting ? "refuse" : "forget")}
            danger
            onConfirm={async () => {
              const { state } = await call<{ state: string }>("plugin.refuse", { import: id });
              if (state === "gone") items.back();
              else await load();
            }}
            onClose={() => setAsking(false)}
          />
        )
        : null}
    </>
  );
}

type Named = { name: string; tools: string[] }[];
type Look = {
  tools: { name: string; description: string; readOnly?: true }[];
  signIn?: true;
};

const LEFT: Record<ImportLeft["why"], Parameters<typeof say>[0]> = {
  local: "leftLocal",
  transport: "leftTransport",
  address: "leftAddress",
  setting: "leftSetting",
  hook: "leftHook",
  guard: "leftGuard",
  program: "leftProgram",
  nomatch: "leftNomatch",
  apps: "leftApps",
  price: "leftPrice",
  tools: "leftTools",
  nottext: "leftNottext",
  link: "leftLink",
  path: "leftPath",
  size: "leftSize",
  unfit: "leftUnfit",
  shortened: "leftShortened",
  unused: "leftUnused",
};

const fromSaid = ({ source }: ImportRead) =>
  source.from === "github"
    ? say("atCommit", {
      commit: source.commit.slice(0, 12),
      repo: `${source.repo}${source.path && `/${source.path}`}`,
    })
    : say("atVersion", { version: source.version, name: source.name });

const licenseSaid = ({ license }: ImportRead) =>
  !license
    ? say("licenseNone")
    : `${say("license", { name: license.name })}${
      license.shares ? "" : `. ${say("licenseOther")}`
    }`;

/** One import's screen, as it's drawn. */
export function ImportShown(
  { shown, busy, said, look, onApprove, onRefuse, onCheck }: {
    shown: Imported;
    busy?: string;
    said?: { words: string; bad?: true };
    look(integration: string): Promise<Look>;
    onApprove(picks: { integrations: Named; agents: Named }): void;
    onRefuse(): void;
    onCheck(): void;
  },
): ReactNode {
  const { waiting, approved, approves, changes } = shown;
  const copy = (waiting ?? approved)!;
  const { integrations, agents, files, left, scripts, problems } = copy;
  const before = approved?.picks;
  const [tools, setTools] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(integrations.map(({ name, url }) => {
      const had = approved?.integrations.find((one) => one.url === url)?.name;
      return [name, before?.integrations.find((one) => one.name === had)?.tools ?? []];
    }))
  );
  const [given, setGiven] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      agents.map(({ key }) => [key, before?.agents.find((one) => one.name === key)?.tools ?? []]),
    )
  );
  const named = (all: Record<string, string[]>): Named =>
    Object.entries(all).map(([name, tools]) => ({ name, tools }));
  const chosen = integrations.length + agents.length > 0;
  const state = stateOf(shown);
  // What it says of its servers, their addresses and headers, isn't a file of it: said by itself.
  const servers = changes?.find(({ path }) => path === "plugin.json");
  return (
    <section className="plugins-one" aria-label={shown.title}>
      <header className="plugins-head">
        <div className="plugins-text">
          <h2>{shown.title}</h2>
          {copy.description ? <p className="plugins-about">{copy.description}</p> : null}
          <span className="plugins-meta">
            <Badge tone={state.tone}>{state.words}</Badge>
            <span>
              {[copy.maker ? say("by", { maker: copy.maker }) : "", by(shown)].filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </div>
        {approves && !shown.gone && (waiting || chosen)
          ? (
            <Button
              variant="primary"
              loading={busy === "approve"}
              disabled={busy !== undefined || problems.length > 0}
              onClick={() => onApprove({ integrations: named(tools), agents: named(given) })}
            >
              {say(waiting ? "approve" : "approveTools")}
            </Button>
          )
          : null}
        <Button variant="ghost" disabled={busy !== undefined} onClick={onRefuse}>
          {say(waiting ? "refuse" : "forget")}
        </Button>
      </header>
      {said
        ? (
          <Notice
            tone={said.bad ? "destructive" : "info"}
            role={said.bad ? "alert" : "status"}
          >
            {said.words}
          </Notice>
        )
        : null}
      {shown.gone ? <Notice tone="destructive">{say("takenDownNote")}</Notice> : null}
      {shown.problem ? <Notice tone="warning">{shown.problem}</Notice> : null}
      {waiting && !approves
        ? <Notice tone="neutral" icon="lock">{say("onlyAdmins")}</Notice>
        : null}
      {problems.length
        ? (
          <Notice tone="warning" title={say("cantInstall")}>
            <ul className="plugins-problems">{problems.map((one) => <li key={one}>{one}</li>)}</ul>
          </Notice>
        )
        : null}
      {!waiting && approved
        ? (
          <Notice
            tone="success"
            action={
              <Button size="sm" loading={busy === "check"} onClick={onCheck}>
                {say("lookNewer")}
              </Button>
            }
          >
            {say("approvedNote", { name: approved.yesName })}{" "}
            <ItemLink item={shown.plugin}>{say("toPlugin")}</ItemLink>
          </Notice>
        )
        : null}
      {left.some(({ why }) => why === "guard")
        ? <Notice tone="warning">{say("guardNote")}</Notice>
        : null}
      {files.some(({ hidden }) => hidden)
        ? <Notice tone="warning">{say("hiddenNote")}</Notice>
        : null}
      <Card as="div">
        <p className="plugins-about">{fromSaid(copy)}</p>
        <p className="plugins-about">
          <a href={copy.page} target="_blank" rel="noreferrer noopener">{say("openPage")}</a>
        </p>
        <p className="plugins-about">{licenseSaid(copy)}</p>
        {scripts.length
          ? <p className="plugins-about">{say("scriptsNote", { files: formatList(scripts) })}</p>
          : null}
      </Card>
      {integrations.length
        ? (
          <section className="plugins-section">
            <h3>{say("reaches")}</h3>
            {integrations.map(({ name, url, header }) => (
              <Card key={name} as="div" className="plugins-offer">
                <div className="plugins-text">
                  <span className="plugins-kind">{say("kindIntegration")}</span>
                  <span className="plugins-name">{url}</span>
                  {header
                    ? <p className="plugins-about">{say("keyIn", { header: header.name })}</p>
                    : null}
                </div>
                <ServerTools
                  name={name}
                  picked={tools[name] ?? []}
                  editable={approves}
                  look={() =>
                    look(name)}
                  onPick={(now) =>
                    setTools((all) => ({ ...all, [name]: now }))}
                />
              </Card>
            ))}
          </section>
        )
        : null}
      {agents.length && approves
        ? (
          <section className="plugins-section">
            {agents.map(({ key, name }) => (
              <details key={key} className="plugins-more">
                <summary>{say("agentTools", { name })}</summary>
                <p className="plugins-about">{say("agentToolsNote")}</p>
                {shown.tools.map((tool) => (
                  <Checkbox
                    key={tool}
                    label={tool}
                    checked={given[key]?.includes(tool) ?? false}
                    onChange={(event) => {
                      const on = event.currentTarget.checked;
                      setGiven((all) => ({ ...all, [key]: toggled(all[key] ?? [], tool, on) }));
                    }}
                  />
                ))}
              </details>
            ))}
          </section>
        )
        : null}
      <section className="plugins-section">
        <h3>{say("readIt")}</h3>
        {servers
          ? (
            <CodeBlock
              title={titleOf(servers.path, servers)}
              code={between(servers.was ?? "", JSON.stringify(integrations, null, 2))}
            />
          )
          : null}
        {(changes ?? []).filter((one) => one.is === "gone").map((one) => (
          <CodeBlock
            key={one.path}
            title={say("isGone", { path: one.path })}
            code={[{ text: one.was ?? "", tone: "removed" }]}
          />
        ))}
        {files.map(({ path, text }) => {
          const change = changes?.find((one) => one.path === path);
          return (
            <CodeBlock
              key={path}
              title={titleOf(path, change)}
              code={change?.was === undefined ? text : between(change.was, text)}
              {
                // What's different is never folded away.
                ...(change ? {} : { lines: LINES })
              }
            />
          );
        })}
      </section>
      {left.length
        ? (
          <section className="plugins-section">
            <h3>{say("leftOut")}</h3>
            <Card as="div">
              <ul className="plugins-problems">
                {left.map(({ what, why, detail }) => (
                  <li key={`${what} ${why} ${detail}`}>
                    {what}: {say(LEFT[why])}
                    {detail ? ` (${detail})` : ""}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )
        : null}
    </section>
  );
}

/** How many lines of a file show before it's opened. */
const LINES = 24;

const toggled = (all: string[], one: string, on: boolean) =>
  on ? [...new Set([...all, one])] : all.filter((other) => other !== one);

const titleOf = (path: string, change?: ImportChange) =>
  change ? say(change.is === "new" ? "isNew" : "isChanged", { path }) : path;

/** Two versions of a text as one: what's the same at both ends, and between them what went and what came. */
export function between(was: string, now: string): CodePart[] {
  const [old, its] = [was.split("\n"), now.split("\n")];
  let start = 0;
  while (start < old.length && start < its.length && old[start] === its[start]) start++;
  let end = 0;
  while (
    end < old.length - start && end < its.length - start &&
    old[old.length - 1 - end] === its[its.length - 1 - end]
  ) end++;
  const parts = [
    { lines: its.slice(0, start) },
    { lines: old.slice(start, old.length - end), tone: "removed" as const },
    { lines: its.slice(start, its.length - end), tone: "added" as const },
    { lines: its.slice(its.length - end) },
  ].filter(({ lines }) => lines.length);
  return parts.map(({ lines, tone }, i) => ({
    text: lines.join("\n") + (i < parts.length - 1 ? "\n" : ""),
    ...(tone ? { tone } : {}),
  }));
}

/** The tools of one server: those it says it has, once asked, and those whoever approves it names. */
function ServerTools(
  { name, picked, editable, look, onPick }: {
    name: string;
    picked: string[];
    editable: boolean;
    look(): Promise<Look>;
    onPick(tools: string[]): void;
  },
): ReactNode {
  const [found, setFound] = useState<Look>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [typed, setTyped] = useState("");
  const all = [
    ...(found?.tools ?? []),
    ...picked.filter((tool) => !found?.tools.some((one) => one.name === tool))
      .map((name): Look["tools"][number] => ({ name, description: "" })),
  ];
  const ask = () => {
    setBusy(true);
    setProblem(undefined);
    look().then(setFound, (error) => setProblem(wordsOf(error))).finally(() => setBusy(false));
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    const tool = typed.trim();
    if (tool) onPick(toggled(picked, tool, true));
    setTyped("");
  };
  return (
    <div className="plugins-confirm">
      <p>{say("toolsFor", { name })}</p>
      <p className="plugins-about">{say("toolsForNote")}</p>
      {all.map((tool) => (
        <div key={tool.name}>
          <Checkbox
            label={tool.name}
            checked={picked.includes(tool.name)}
            disabled={!editable}
            onChange={(event) => onPick(toggled(picked, tool.name, event.currentTarget.checked))}
          />
          {tool.description || tool.readOnly
            ? (
              <p className="plugins-about">
                {tool.description}
                {tool.readOnly ? ` (${say("changesNothing")})` : ""}
              </p>
            )
            : null}
        </div>
      ))}
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      {found?.signIn ? <Notice tone="info">{say("toolsSignIn")}</Notice> : null}
      {found && !found.signIn && !found.tools.length ? <p>{say("toolsNone")}</p> : null}
      {editable
        ? (
          <>
            <Button size="sm" loading={busy} onClick={ask}>{say("toolsLook")}</Button>
            <form className="plugins-bring" onSubmit={add}>
              <Field label={say("toolName")}>
                {(control) => (
                  <Input
                    {...control}
                    value={typed}
                    maxLength={500}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => setTyped(event.currentTarget.value)}
                  />
                )}
              </Field>
              <Button type="submit" size="sm">{say("addTool")}</Button>
            </form>
          </>
        )
        : null}
    </div>
  );
}
