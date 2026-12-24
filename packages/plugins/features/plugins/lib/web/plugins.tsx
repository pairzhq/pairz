/**
 * A space's plugins on the web, or the whole org's: the list (each with what it brings and where
 * it stands), and one's own screen, opened in its place (`?item=`, the web
 * shell's items). The screen says what the plugin adds, reaches and charges,
 * whoever reads it; those who manage the space install it, after a dialog
 * that says the same in short, prices included. While it's installed the
 * screen counts its parts as they arrive, for everyone there; an install that
 * stopped says why and goes on from there; installed, it says what to do
 * first, and whom to ask, and changes from there: to another version, or
 * away (./changing.tsx). What the whole org has, a space turns on and off for
 * itself, in its own words (./said.ts, `Where`). Nothing here knows any one plugin.
 */
import { type ReactNode, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  Icon,
  type IconName,
  Input,
  ItemLink,
  Notice,
  Skeleton,
  type Tone,
} from "pairz/web";
import { ORG } from "pairz/features/spaces/contract";
import { formatList, sayText } from "pairz/web/words";
import type { Install, Listed, Shown, State } from "../../contract.ts";
import { actsSaid, chargeSaid, counted, type Where, whereOf } from "./said.ts";
import { Offers, RemoveDialog, UpdateDialog } from "./changing.tsx";
import { type Call, stampOf, useList, useOne, wordsOf } from "./load.ts";
import { Brought, importIn, ImportScreen, itemOf } from "./outside.tsx";
import { say } from "./words.ts";

/** Past this many, a search shows. */
const SEARCHED = 8;

const STATES: Record<State, { tone: Tone; word: State }> = {
  offered: { tone: "neutral", word: "offered" },
  installing: { tone: "info", word: "installing" },
  installed: { tone: "success", word: "installed" },
  updating: { tone: "info", word: "updating" },
  removing: { tone: "neutral", word: "removing" },
};

function StateBadge(
  { state, everywhere, problem }: Pick<Listed, "state" | "everywhere"> & { problem?: string },
): ReactNode {
  if (problem) return <Badge tone="warning">{say("stopped")}</Badge>;
  // The whole org's, which this space hasn't turned on.
  if (everywhere && state === "offered") return <Badge tone="info">{say("notOnHere")}</Badge>;
  const { tone, word } = STATES[state];
  return <Badge tone={tone}>{say(everywhere && state === "installed" ? "everywhere" : word)}
  </Badge>;
}

/** What a plugin is shown with: its own emoji, or the usual mark. */
export const Mark = ({ icon, size }: { icon?: string; size: number }): ReactNode => (
  <span className="plugins-mark" aria-hidden="true">
    {icon ?? <Icon name="gift" size={size} />}
  </span>
);

/** A space's plugins (or the whole org's, `*`), or (with `item`) one of them. */
export function Plugins(
  { call, space, item, records, compact }: {
    call: Call;
    space: string;
    item?: string;
    /** The install records there, live: the space's, and the whole org's. */
    records?: Install[];
    compact?: boolean;
  },
): ReactNode {
  const className = `plugins${compact ? " plugins-compact" : ""}`;
  const stamp = stampOf(records);
  return (
    <div className={className}>
      {item && importIn(item) !== undefined
        ? <ImportScreen key={item} call={call} id={importIn(item)!} />
        : item
        ? (
          <Opened
            key={item}
            call={call}
            space={space}
            plugin={item}
            stamp={stamp}
            record={records?.find((one) => one.plugin === item && one.space === space)}
          />
        )
        : <All call={call} space={space} stamp={stamp} records={records ?? []} />}
    </div>
  );
}

const Waiting = (): ReactNode => (
  <div className="plugins" aria-busy="true">
    {[0, 1, 2].map((i) => <Skeleton key={i} height={72} radius="lg" />)}
  </div>
);

const Failed = ({ words, again }: { words: string; again(): void }): ReactNode => (
  <Notice
    tone="destructive"
    title={say("couldntLoad")}
    action={<Button size="sm" onClick={again}>{say("tryAgain")}</Button>}
  >
    {words}
  </Notice>
);

function All(
  { call, space, stamp, records }: {
    call: Call;
    space: string;
    stamp: string;
    records: Install[];
  },
): ReactNode {
  const { answer, failed, load } = useList(call, space, stamp);
  if (failed && !answer) return <Failed words={failed} again={() => void load()} />;
  return answer
    ? (
      <>
        <PluginList plugins={answer.plugins} space={space} records={records} />
        <Brought call={call} space={space} />
      </>
    )
    : <Waiting />;
}

/** The list, as it's drawn. */
export function PluginList(
  { plugins, space, records }: {
    plugins: Listed[];
    space: string;
    records: Pick<Install, "plugin" | "space" | "problem">[];
  },
): ReactNode {
  const [words, setWords] = useState("");
  if (!plugins.length) {
    return <EmptyState icon="gift" title={say("emptyTitle")}>{say("empty")}</EmptyState>;
  }
  // The whole org's says so where the space has none of its own.
  const recordOf = (plugin: string) => {
    const its = records.filter((one) => one.plugin === plugin);
    return its.find((one) => one.space === space) ?? its[0];
  };
  const typed = words.trim().toLowerCase();
  const found = plugins.filter((one) =>
    `${one.title} ${sayText(one.description ?? "")}`.toLowerCase().includes(typed)
  );
  return (
    <>
      <p className="plugins-intro">{say(space === ORG ? "introOrg" : "intro")}</p>
      {plugins.length > SEARCHED
        ? (
          <Input
            type="search"
            icon="search"
            value={words}
            onChange={(event) => setWords(event.currentTarget.value)}
            placeholder={say("search")}
            aria-label={say("search")}
          />
        )
        : null}
      {found.length
        ? (
          <Card as="div" padding="none">
            <ul className="plugins-list" aria-label={say("tab")}>
              {found.map((one) => (
                <li key={one.plugin} className="plugins-row">
                  <Mark icon={one.icon} size={18} />
                  <div className="plugins-text">
                    <ItemLink
                      item={one.plugin}
                      className="plugins-name"
                      label={say("open", { name: one.title })}
                    >
                      {one.title}
                    </ItemLink>
                    {one.description
                      ? <p className="plugins-about">{sayText(one.description)}</p>
                      : null}
                    <span className="plugins-meta">
                      <StateBadge
                        state={one.state}
                        everywhere={one.everywhere}
                        problem={recordOf(one.plugin)?.problem}
                      />
                      {one.outside ? <Badge tone="neutral">{say("outside")}</Badge> : null}
                      <span>{counted(one.adds)}</span>
                      {one.charges ? <span>{say("hasPrices")}</span> : null}
                      {one.newer ? <Badge tone="info">{say("newer")}</Badge> : null}
                    </span>
                  </div>
                  <Icon name="chevron" size={16} />
                </li>
              ))}
            </ul>
          </Card>
        )
        : <p className="plugins-intro">{say("noMatch", { words })}</p>}
    </>
  );
}

function Opened(
  { call, space, plugin, stamp, record }: {
    call: Call;
    space: string;
    plugin: string;
    stamp: string;
    record?: Install;
  },
): ReactNode {
  const { answer, failed, load } = useOne(call, plugin, space, stamp);
  const [asking, setAsking] = useState<"install" | "update" | "remove">();
  const [busy, setBusy] = useState<string>();
  const [refused, setRefused] = useState<string>();
  if (failed && !answer) return <Failed words={failed} again={() => void load()} />;
  if (!answer) return <Waiting />;
  const act = (action: "install" | "update" | "remove", input: Record<string, unknown> = {}) =>
    call(`plugin.${action}`, { plugin, space, ...input }).finally(load);
  /** Runs one with no question, `named` while it does, and says why it didn't work. */
  const run = (named: string, ...given: Parameters<typeof act>) => {
    setBusy(named);
    setRefused(undefined);
    void act(...given).catch((error) => setRefused(wordsOf(error))).finally(() =>
      setBusy(undefined)
    );
  };
  // Its parts as they arrive, before the rest is asked again.
  const made = record && record.state !== "removed"
    ? Object.values(record.parts).reduce((sum, parts) => sum + Object.keys(parts).length, 0)
    : answer.made;
  const shown = { ...answer, made };
  const { update } = shown;
  const where = whereOf(space, shown);
  const close = () => setAsking(undefined);
  return (
    <>
      <PluginScreen
        shown={shown}
        space={space}
        {...(busy ? { busy } : {})}
        {...(refused ? { refused } : {})}
        onAsk={setAsking}
        onGoOn={() =>
          run(
            "going",
            shown.state === "removing"
              ? "remove"
              : shown.state === "updating"
              ? "update"
              : "install",
          )}
        onTake={(part) => run(part, "update", { take: [part] })}
      />
      {asking === "install"
        ? (
          <InstallDialog
            shown={shown}
            where={where}
            onInstall={(running) => act("install", { running })}
            onClose={close}
          />
        )
        : asking === "update" && update
        ? (
          <UpdateDialog
            shown={shown}
            update={update}
            onUpdate={() => act("update", update.asks ? { confirm: update.version } : {})}
            onClose={close}
          />
        )
        : asking === "remove"
        ? (
          <RemoveDialog
            shown={shown}
            where={where}
            onRemove={(discard) => act("remove", { discard })}
            onClose={close}
          />
        )
        : null}
    </>
  );
}

const NOTES = { space: "confirmNote", org: "confirmNoteOrg", part: "confirmNoteOn" } as const;

/** Asking before it's installed: what it brings, reaches and charges, and whether its routines run. */
export function InstallDialog(
  { shown, where, onInstall, onClose }: {
    shown: Shown;
    where: Where;
    onInstall(running: boolean): Promise<unknown>;
    onClose(): void;
  },
): ReactNode {
  const [running, setRunning] = useState(false);
  const { adds, reaches, charges } = shown;
  const kept = {
    agents: adds.agents.length,
    uses: reaches.agents.length,
    skills: adds.skills.length,
    integrations: reaches.integrations.length,
  };
  // What a space has its own of, wherever the rest is.
  const own = { boards: adds.boards.length, routines: adds.routines.length };
  const parts = counted({ ...where === "part" ? {} : kept, ...where === "org" ? {} : own });
  const services = where === "part"
    ? ""
    : formatList(reaches.integrations.map(({ url }) => hostOf(url)));
  const { install, installTitle } = actsSaid(where, shown.title);
  return (
    <ConfirmDialog
      title={installTitle}
      message={where === "part" && !parts
        ? say("confirmNoteOnPrices")
        : say(NOTES[where], { parts })}
      confirmLabel={install}
      onConfirm={() => onInstall(running)}
      onClose={onClose}
    >
      <div className="plugins-confirm">
        {where === "org" && counted(own)
          ? <p>{say("confirmSpaces", { parts: counted(own) })}</p>
          : null}
        {services ? <p>{say("confirmReaches", { services })}</p> : null}
        <p>{charges.length ? say("confirmPrices") : say("noCharge")}</p>
        {charges.length ? <Charges shown={shown} /> : null}
        {adds.routines.length && where !== "org"
          ? (
            <div>
              <Checkbox
                label={say("turnOn")}
                checked={running}
                onChange={(event) => setRunning(event.currentTarget.checked)}
              />
              <p className="plugins-about">{say("turnOnNote")}</p>
            </div>
          )
          : null}
        {shown.made && shown.made < shown.parts
          ? <p role="status">{say("progress", { made: shown.made, parts: shown.parts })}</p>
          : null}
      </div>
    </ConfirmDialog>
  );
}

const hostOf = (url: string) => URL.canParse(url) ? new URL(url).host : url;

const Charges = ({ shown }: { shown: Shown }): ReactNode => (
  <dl className="plugins-charges">
    {shown.charges.map((charge) => (
      <div key={charge.name}>
        <dt>{sayText(charge.title)}</dt>
        <dd>{chargeSaid(charge, shown.adds.boards)}</dd>
      </div>
    ))}
  </dl>
);

/** One plugin's screen, as it's drawn. */
export function PluginScreen(
  { shown, space, busy, refused, onAsk, onGoOn, onTake }: {
    shown: Shown;
    space: string;
    /** What it's at: `going` on, or the part being taken. */
    busy?: string;
    /** Why that didn't work. */
    refused?: string;
    onAsk(what: "install" | "update" | "remove"): void;
    onGoOn(): void;
    onTake(part: string): void;
  },
): ReactNode {
  const { state, manage, offered, problems, answers, problem, update, offers } = shown;
  const underway = state === "installing" || state === "updating" || state === "removing";
  const where = whereOf(space, shown);
  const acts = actsSaid(where, shown.title);
  const at = where === "org" ? [] : [`in=${encodeURIComponent(space)}`];
  const page = (kind: string, id?: string, query = at.map((one) => `?${one}`).join("")) =>
    id === undefined ? {} : { href: `/${kind}/${encodeURIComponent(id)}${query}` };
  const toolbox = where === "org"
    ? "/org?tab=integrations"
    : `/space/${encodeURIComponent(space)}?tab=tools`;
  const about = [
    shown.maker ? say("by", { maker: shown.maker }) : "",
    say("version", { version: shown.version }),
  ].filter(Boolean).join(" · ");
  const stopped = refused ?? problem;
  const { adds, reaches } = shown;
  return (
    <section className="plugins-one" aria-label={shown.title}>
      <header className="plugins-head">
        <Mark icon={shown.icon} size={22} />
        <div className="plugins-text">
          <h2>{shown.title}</h2>
          {shown.description ? <p className="plugins-about">{sayText(shown.description)}</p> : null}
          <span className="plugins-meta">
            <StateBadge
              state={state}
              everywhere={shown.everywhere}
              {...(underway && stopped && !busy ? { problem: stopped } : {})}
            />
            <span>{about}</span>
          </span>
          {shown.spaces && !underway && adds.boards.length + adds.routines.length
            ? (
              <p className="plugins-about">
                {shown.spaces.length
                  ? say("onIn", { spaces: formatList(shown.spaces) })
                  : say("onNowhere")}
              </p>
            )
            : null}
        </div>
        {offered && manage && state === "offered"
          ? (
            <Button
              variant="primary"
              disabled={problems.length > 0}
              onClick={() => onAsk("install")}
            >
              {acts.install}
            </Button>
          )
          : null}
        {manage && state !== "offered" && state !== "removing"
          ? <Button variant="ghost" onClick={() => onAsk("remove")}>{acts.remove}</Button>
          : null}
      </header>
      {offered ? null : <Notice tone="neutral">{say("notOffered")}</Notice>}
      {shown.outside
        ? (
          <Notice tone="neutral" icon="globe">
            {say("outside")}
            {manage
              ? (
                <>
                  . <ItemLink item={itemOf(shown.outside)}>{say("outsideOpen")}</ItemLink>
                </>
              )
              : null}
          </Notice>
        )
        : null}
      {offered && !manage && state === "offered"
        ? <Notice tone="neutral" icon="lock">{acts.managers}</Notice>
        : null}
      {offered && !manage && state === "installed" && where === "part"
        ? <Notice tone="neutral" icon="lock">{say("orgChanges")}</Notice>
        : null}
      {problems.length
        ? (
          <Notice tone="warning" title={say(update ? "cantUpdate" : "cantInstall")}>
            <ul className="plugins-problems">
              {problems.map((one) => <li key={one}>{one}</li>)}
            </ul>
          </Notice>
        )
        : null}
      {update
        ? (
          <Notice
            tone="info"
            title={say("newer")}
            action={
              <Button
                size="sm"
                variant="primary"
                disabled={problems.length > 0}
                onClick={() => onAsk("update")}
              >
                {say("update")}
              </Button>
            }
          >
            {say("newerNote", { version: update.version, installed: shown.version })}
          </Notice>
        )
        : null}
      {!underway && refused ? <Notice tone="destructive" role="alert">{refused}</Notice> : null}
      {underway
        ? (
          <Notice
            tone={stopped && !busy ? "warning" : "info"}
            role="status"
            title={state === "installing"
              ? say("progress", { made: shown.made, parts: shown.parts })
              : say(state)}
            action={manage && (offered || state === "removing")
              ? <Button size="sm" loading={!!busy} onClick={onGoOn}>{say("goOn")}</Button>
              : null}
          >
            {busy ? null : stopped}
          </Notice>
        )
        : null}
      {state === "installed" && (shown.start || answers)
        ? (
          <Notice
            tone="success"
            action={answers
              ? (
                <Button
                  size="sm"
                  variant="primary"
                  icon="chat"
                  href={`/?${[...at, `to=${encodeURIComponent(answers.id)}`].join("&")}`}
                >
                  {say("ask", { name: answers.name })}
                </Button>
              )
              : null}
          >
            {shown.start && sayText(shown.start)}
          </Notice>
        )
        : null}
      {offers.length
        ? <Offers offers={offers} onTake={onTake} {...(busy ? { busy } : {})} />
        : null}
      {adds.agents.length + adds.skills.length + adds.boards.length + adds.routines.length
        ? (
          <Section title={say("adds")}>
            {adds.agents.map((one) => (
              <Item
                key={`agent:${one.name}`}
                kind={say("kindAgent")}
                icon="bot"
                name={one.name}
                about={one.description && sayText(one.description)}
                {...page("agent", one.id, "")}
              />
            ))}
            {adds.skills.map((one) => (
              <Item
                key={`skill:${one.name}`}
                kind={say("kindSkill")}
                icon="sparkles"
                name={one.name}
                about={one.description && sayText(one.description)}
                {...page("skill", one.id)}
              />
            ))}
            {adds.boards.map((one) => (
              <Item
                key={`board:${one.name}`}
                kind={say("kindBoard")}
                icon="check-circle"
                name={one.name}
                about={[
                  say("boardHas", { columns: formatList(one.columns) }),
                  one.fields.length
                    ? say("boardFields", { fields: formatList(one.fields.map((f) => f.name)) })
                    : "",
                ].filter(Boolean).join(". ")}
                {...page("board", one.id)}
              />
            ))}
            {adds.routines.map((one) => (
              <Item
                key={`routine:${one.name}`}
                kind={say("kindRoutine")}
                icon="activity"
                name={one.name}
                {...(one.id ? {} : { about: say("routinePaused") })}
                {...page("routine", one.id, "")}
              />
            ))}
          </Section>
        )
        : null}
      {offered
        ? (
          <>
            <Section title={say("reaches")}>
              {reaches.integrations.map((one) => (
                <Item
                  key={`integration:${one.name}`}
                  kind={say("kindIntegration")}
                  icon="globe"
                  name={hostOf(one.url)}
                  about={one.tools.length
                    ? say("integrationTools", { tools: formatList(one.tools) })
                    : say("noToolsYet")}
                  {...(one.id ? { more: say("connect") } : {})}
                  {...(one.id ? { href: `${toolbox}&item=${one.id}` } : {})}
                />
              ))}
              {reaches.agents.length
                ? (
                  <Item
                    kind={say("kindUses")}
                    icon="bot"
                    name={formatList(reaches.agents)}
                  />
                )
                : null}
              {reaches.tools.length
                ? <Item kind={say("kindTools")} icon="tool" name={formatList(reaches.tools)} />
                : null}
              {reaches.integrations.length + reaches.agents.length + reaches.tools.length
                ? null
                : <li className="plugins-none">{say("nothingReached")}</li>}
            </Section>
            <section className="plugins-section">
              <h3>{say("charges")}</h3>
              <Card as="div">
                {shown.charges.length
                  ? <Charges shown={shown} />
                  : <p className="plugins-none">{say("noCharge")}</p>}
              </Card>
            </section>
          </>
        )
        : null}
    </section>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }): ReactNode => (
  <section className="plugins-section">
    <h3>{title}</h3>
    <Card as="div" padding="none">
      <ul className="plugins-list" aria-label={title}>{children}</ul>
    </Card>
  </section>
);

/** One thing it adds or reaches: what kind, its name (a link, once it's there) and what it is. */
const Item = (
  { kind, icon, name, about, href, more }: {
    kind: string;
    icon: IconName;
    name: string;
    about?: string;
    href?: string;
    more?: string;
  },
): ReactNode => (
  <li className="plugins-row">
    <Icon name={icon} size={16} />
    <div className="plugins-text">
      <span className="plugins-kind">{kind}</span>
      {href && !more
        ? <a className="plugins-name" href={href}>{name}</a>
        : <span className="plugins-name">{name}</span>}
      {about ? <p className="plugins-about">{about}</p> : null}
      {more ? <a href={href}>{more}</a> : null}
    </div>
  </li>
);
