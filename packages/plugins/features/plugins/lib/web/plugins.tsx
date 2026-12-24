/**
 * A space's plugins on the web: the list (each with what it brings and where
 * it stands), and one's own screen, opened in its place (`?item=`, the web
 * shell's items). The screen says what the plugin adds, reaches and charges,
 * whoever reads it; those who manage the space install it, after a dialog
 * that says the same in short, prices included. While it's installed the
 * screen counts its parts as they arrive, for everyone there; an install that
 * stopped says why and goes on from there; installed, it says what to do
 * first, and whom to ask. Nothing here knows any one plugin.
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
import { formatList } from "pairz/web/words";
import type { Install, Listed, Shown } from "../../contract.ts";
import { chargeSaid, counted } from "./said.ts";
import { type Call, stampOf, useList, useOne, wordsOf } from "./load.ts";
import { say } from "./words.ts";

/** Past this many, a search shows. */
const SEARCHED = 8;

const STATES: Record<Listed["state"], { tone: Tone; word: "offered" | Install["state"] }> = {
  offered: { tone: "neutral", word: "offered" },
  installing: { tone: "info", word: "installing" },
  installed: { tone: "success", word: "installed" },
  removing: { tone: "neutral", word: "removing" },
};

function StateBadge(
  { state, everywhere, problem }: Pick<Listed, "state" | "everywhere"> & { problem?: string },
): ReactNode {
  if (problem) return <Badge tone="warning">{say("stopped")}</Badge>;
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

/** A space's plugins, or (with `item`) one of them. */
export function Plugins(
  { call, space, item, records, compact }: {
    call: Call;
    space: string;
    item?: string;
    /** The space's install records, live. */
    records?: Install[];
    compact?: boolean;
  },
): ReactNode {
  const className = `plugins${compact ? " plugins-compact" : ""}`;
  const stamp = stampOf(records);
  return (
    <div className={className}>
      {item
        ? (
          <Opened
            key={item}
            call={call}
            space={space}
            plugin={item}
            stamp={stamp}
            record={records?.find((one) => one.plugin === item)}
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
  return answer ? <PluginList plugins={answer.plugins} records={records} /> : <Waiting />;
}

/** The list, as it's drawn. */
export function PluginList(
  { plugins, records }: { plugins: Listed[]; records: Pick<Install, "plugin" | "problem">[] },
): ReactNode {
  const [words, setWords] = useState("");
  if (!plugins.length) {
    return <EmptyState icon="gift" title={say("emptyTitle")}>{say("empty")}</EmptyState>;
  }
  const typed = words.trim().toLowerCase();
  const found = plugins.filter((one) =>
    `${one.title} ${one.description ?? ""}`.toLowerCase().includes(typed)
  );
  return (
    <>
      <p className="plugins-intro">{say("intro")}</p>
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
                    {one.description ? <p className="plugins-about">{one.description}</p> : null}
                    <span className="plugins-meta">
                      <StateBadge
                        state={one.state}
                        everywhere={one.everywhere}
                        problem={records.find((r) => r.plugin === one.plugin)?.problem}
                      />
                      <span>{counted(one.adds)}</span>
                      {one.charges ? <span>{say("hasPrices")}</span> : null}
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
  const [asking, setAsking] = useState(false);
  const [running, setRunning] = useState(false);
  const [refused, setRefused] = useState<string>();
  if (failed && !answer) return <Failed words={failed} again={() => void load()} />;
  if (!answer) return <Waiting />;
  const install = (input: { running?: boolean } = {}) =>
    call("plugin.install", { plugin, space, ...input }).finally(load);
  const goOn = () => {
    setRunning(true);
    setRefused(undefined);
    void install().catch((error) => setRefused(wordsOf(error))).finally(() => setRunning(false));
  };
  // Its parts as they arrive, before the rest is asked again.
  const made = record
    ? Object.values(record.parts).reduce((sum, parts) => sum + Object.keys(parts).length, 0)
    : answer.made;
  return (
    <>
      <PluginScreen
        shown={{ ...answer, made }}
        space={space}
        busy={running}
        {...(refused ? { refused } : {})}
        onInstall={() => setAsking(true)}
        onGoOn={goOn}
      />
      {asking
        ? (
          <InstallDialog
            shown={{ ...answer, made }}
            onInstall={(on) => install({ running: on })}
            onClose={() => setAsking(false)}
          />
        )
        : null}
    </>
  );
}

/** Asking before it's installed: what it brings, reaches and charges, and whether its routines run. */
export function InstallDialog(
  { shown, onInstall, onClose }: {
    shown: Shown;
    onInstall(running: boolean): Promise<unknown>;
    onClose(): void;
  },
): ReactNode {
  const [running, setRunning] = useState(false);
  const { adds, reaches, charges } = shown;
  const parts = counted({
    agents: adds.agents.length,
    uses: reaches.agents.length,
    skills: adds.skills.length,
    boards: adds.boards.length,
    routines: adds.routines.length,
    integrations: reaches.integrations.length,
  });
  const services = formatList(reaches.integrations.map(({ url }) => hostOf(url)));
  return (
    <ConfirmDialog
      title={say("confirmTitle", { name: shown.title })}
      message={say("confirmNote", { parts })}
      confirmLabel={say("install")}
      onConfirm={() => onInstall(running)}
      onClose={onClose}
    >
      <div className="plugins-confirm">
        {services ? <p>{say("confirmReaches", { services })}</p> : null}
        <p>{charges.length ? say("confirmPrices") : say("noCharge")}</p>
        {charges.length ? <Charges shown={shown} /> : null}
        {adds.routines.length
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
        <dt>{charge.title}</dt>
        <dd>{chargeSaid(charge, shown.adds.boards)}</dd>
      </div>
    ))}
  </dl>
);

/** One plugin's screen, as it's drawn. */
export function PluginScreen(
  { shown, space, busy, refused, onInstall, onGoOn }: {
    shown: Shown;
    space: string;
    busy?: boolean;
    /** Why going on didn't work. */
    refused?: string;
    onInstall(): void;
    onGoOn(): void;
  },
): ReactNode {
  const { state, manage, offered, problems, answers, problem } = shown;
  const at = `in=${encodeURIComponent(space)}`;
  const page = (kind: string, id?: string, query = `?${at}`) =>
    id === undefined ? {} : { href: `/${kind}/${encodeURIComponent(id)}${query}` };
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
          {shown.description ? <p className="plugins-about">{shown.description}</p> : null}
          <span className="plugins-meta">
            <StateBadge
              state={state}
              everywhere={shown.everywhere}
              {...(stopped && !busy ? { problem: stopped } : {})}
            />
            <span>{about}</span>
          </span>
        </div>
        {offered && manage && state === "offered"
          ? (
            <Button variant="primary" disabled={problems.length > 0} onClick={onInstall}>
              {say("install")}
            </Button>
          )
          : null}
      </header>
      {offered ? null : <Notice tone="neutral">{say("notOffered")}</Notice>}
      {offered && !manage && state === "offered"
        ? <Notice tone="neutral" icon="lock">{say("managersInstall")}</Notice>
        : null}
      {problems.length
        ? (
          <Notice tone="warning" title={say("cantInstall")}>
            <ul className="plugins-problems">
              {problems.map((one) => <li key={one}>{one}</li>)}
            </ul>
          </Notice>
        )
        : null}
      {state === "installing"
        ? (
          <Notice
            tone={stopped && !busy ? "warning" : "info"}
            role="status"
            title={say("progress", { made: shown.made, parts: shown.parts })}
            action={manage && offered
              ? <Button size="sm" loading={busy} onClick={onGoOn}>{say("goOn")}</Button>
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
                  href={`/?${at}&to=${encodeURIComponent(answers.id)}`}
                >
                  {say("ask", { name: answers.name })}
                </Button>
              )
              : null}
          >
            {shown.start}
          </Notice>
        )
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
                about={one.description}
                {...page("agent", one.id, "")}
              />
            ))}
            {adds.skills.map((one) => (
              <Item
                key={`skill:${one.name}`}
                kind={say("kindSkill")}
                icon="sparkles"
                name={one.name}
                about={one.description}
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
                  about={say("integrationTools", { tools: formatList(one.tools) })}
                  {...(one.id ? { more: say("connect") } : {})}
                  {...(one.id
                    ? { href: `/space/${encodeURIComponent(space)}?tab=tools&item=${one.id}` }
                    : {})}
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
