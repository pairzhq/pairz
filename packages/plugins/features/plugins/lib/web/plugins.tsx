/**
 * A space's plugins on the web, or every space's (the org's page): the list (each with what it
 * brings, where it stands and who sees it), and one's own screen, opened in its place (`?item=`, the web
 * shell's items). The screen says what the plugin adds, reaches and charges,
 * whoever reads it; those who manage the space install it, after a dialog
 * that says the same in short, prices included; installed, it says what to do
 * first, and whom to ask, and changes from there: to other spaces, to another
 * version, or away (./changing.tsx). On the org's page, installing one asks
 * who it's for. Nothing here knows any one plugin.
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
  useItems,
} from "pairz/web";
import type { ViewContext } from "pairz";
import { ALL, ORG, OUT, placePath, type Seen } from "pairz/features/spaces/contract";
import { SeenBy, SeenPick, SeenTag } from "pairz/features/spaces/web";
import { formatList, sayText } from "pairz/web/words";
import type { Install, Listed, Shown, State } from "../../contract.ts";
import { chargeSaid, counted, forOf, kindSaid } from "./said.ts";
import { Offers, RemoveDialog, UpdateDialog } from "./changing.tsx";
import { type Call, stampOf, useList, useOne, wordsOf } from "./load.ts";
import { Brought, importIn, ImportScreen, itemOf } from "./outside.tsx";
import { say } from "./words.ts";

/** Past this many, a search shows. */
const SEARCHED = 8;

const TONES: Record<State, Tone> = {
  offered: "neutral",
  installed: "success",
};

const StateBadge = ({ state }: { state: State }): ReactNode => (
  <Badge tone={TONES[state]}>{say(state)}</Badge>
);

/**
 * A plugin's item, in a place's list: its name; on the org's page, of an install that isn't for
 * all spaces, with one that has it, since there may be several.
 */
export const itemIn = (place: string, { plugin, in: list }: Pick<Listed, "plugin" | "in">) =>
  place !== ORG || !list || list.includes(ALL) ? plugin : `${plugin}@${list[0]}`;

/** The plugin an item names, and the place its install is asked at. */
function namedBy(place: string, item: string): { plugin: string; space: string } {
  const at = item.indexOf("@");
  return at < 0
    ? { plugin: item, space: place }
    : { plugin: item.slice(0, at), space: item.slice(at + 1) };
}

/** What a plugin is shown with: its own emoji, or the usual mark. */
export const Mark = ({ icon, size }: { icon?: string; size: number }): ReactNode => (
  <span className="plugins-mark" aria-hidden="true">
    {icon ?? <Icon name="gift" size={size} />}
  </span>
);

type Ctx = ViewContext<ReactNode>;

/** A space's plugins (or every space's, `*`), or (with `item`) one of them. */
export function Plugins(
  { ctx, space, picked, item, records, compact }: {
    ctx: Ctx;
    space: string;
    /** On the org's page, the space whose are listed: all of them, unless one's picked. */
    picked?: string;
    item?: string;
    /** The install records there, live. */
    records?: Install[];
    compact?: boolean;
  },
): ReactNode {
  const className = `plugins${compact ? " plugins-compact" : ""}`;
  const stamp = stampOf(records);
  return (
    <div className={className}>
      {item && importIn(item) !== undefined
        ? <ImportScreen key={item} call={ctx.call} id={importIn(item)!} />
        : item
        ? <Opened key={item} ctx={ctx} place={space} {...namedBy(space, item)} stamp={stamp} />
        : <All ctx={ctx} page={space} space={picked ?? space} stamp={stamp} />}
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
  { ctx, page, space, stamp }: { ctx: Ctx; page: string; space: string; stamp: string },
): ReactNode {
  const { call } = ctx;
  const { answer, failed, load } = useList(call, space, stamp);
  if (failed && !answer) return <Failed words={failed} again={() => void load()} />;
  return answer
    ? (
      <>
        <PluginList ctx={ctx} plugins={answer.plugins} page={page} space={space} />
        <Brought call={call} space={space} />
      </>
    )
    : <Waiting />;
}

/** The list, as it's drawn. */
export function PluginList(
  { ctx, plugins, page, space = page }: {
    ctx: Ctx;
    plugins: Listed[];
    /** The page it's on, and the space whose they are, when the org's has one picked. */
    page: string;
    space?: string;
  },
): ReactNode {
  const [words, setWords] = useState("");
  if (!plugins.length) {
    return <EmptyState icon="gift" title={say("emptyTitle")}>{say("empty")}</EmptyState>;
  }
  const typed = words.trim().toLowerCase();
  const found = plugins.filter((one) =>
    `${one.title} ${sayText(one.description ?? "")}`.toLowerCase().includes(typed)
  );
  return (
    <>
      <p className="plugins-intro">{say(page === ORG ? "introOrg" : "intro")}</p>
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
                <li key={`${one.plugin} ${one.in}`} className="plugins-row">
                  <Mark icon={one.icon} size={18} />
                  <div className="plugins-text">
                    <ItemLink
                      item={itemIn(page, one)}
                      className="plugins-name"
                      label={say("open", { name: one.title })}
                    >
                      {one.title}
                    </ItemLink>
                    {one.description
                      ? <p className="plugins-about">{sayText(one.description)}</p>
                      : null}
                    <span className="plugins-meta">
                      <StateBadge state={one.state} />
                      {one.in ? <SeenTag ctx={ctx} value={one.in} here={space} /> : null}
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
  { ctx, place, space, plugin, stamp }: {
    ctx: Ctx;
    /** The page it's on, and where its install is. */
    place: string;
    space: string;
    plugin: string;
    stamp: string;
  },
): ReactNode {
  const call: Call = ctx.call;
  const items = useItems();
  const { answer, failed, load } = useOne(call, plugin, space, stamp);
  const [asking, setAsking] = useState<"install" | "update" | "remove">();
  const [busy, setBusy] = useState<string>();
  const [refused, setRefused] = useState<string>();
  if (failed && !answer) return <Failed words={failed} again={() => void load()} />;
  if (!answer) return <Waiting />;
  const shown = answer;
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
  const { update } = shown;
  const close = () => setAsking(undefined);
  const install = async ({ running, list }: Chosen) => {
    await act("install", { running, ...(list ? { space: list } : {}) });
    // The org's page has one for these spaces now.
    if (list) items.open(itemIn(place, { plugin, in: list }));
  };
  return (
    <>
      <PluginScreen
        shown={shown}
        space={place}
        seen={shown.install && shown.in
          ? (
            <SeenBy
              ctx={ctx}
              on="pluginInstall"
              id={shown.install}
              name={shown.title}
              value={shown.in}
              guests={say("seenGuests")}
            />
          )
          : null}
        {...(busy ? { busy } : {})}
        {...(refused ? { refused } : {})}
        onAsk={setAsking}
        onTake={(part) => run(part, "update", { take: [part] })}
      />
      {asking === "install"
        ? (
          <InstallDialog
            shown={shown}
            {...(place === ORG ? { ctx } : {})}
            onInstall={install}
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
            whom={forOf(space, shown)}
            onRemove={(discard) => act("remove", { discard })}
            onClose={close}
          />
        )
        : null}
    </>
  );
}

/** What someone said as they install one: whether its routines run, and which spaces it's for. */
export type Chosen = { running: boolean; list?: Seen };

/**
 * Asking before it's installed: what it brings, reaches and charges, whether its routines run,
 * and, with `ctx` (the org's page), who it's for.
 */
export function InstallDialog(
  { ctx, shown, onInstall, onClose }: {
    ctx?: Ctx;
    shown: Shown;
    onInstall(chosen: Chosen): Promise<unknown>;
    onClose(): void;
  },
): ReactNode {
  const [running, setRunning] = useState(false);
  const [list, setList] = useState<Seen>();
  const forAll = shown.where.includes("org");
  const forSome = shown.where.includes("space");
  const { adds, reaches, charges, title: name } = shown;
  const parts = counted({
    agents: adds.agents.length,
    uses: reaches.agents.length,
    skills: adds.skills.length,
    integrations: reaches.integrations.length,
    workflows: adds.workflows.length,
    routines: adds.routines.length,
  });
  const services = formatList(reaches.integrations.map(({ url }) => hostOf(url)));
  return (
    <ConfirmDialog
      title={say(ctx ? "confirmTitleMore" : "confirmTitle", { name })}
      message={say(ctx ? "confirmNoteMore" : "confirmNote", { parts })}
      confirmLabel={say("install")}
      onConfirm={() => {
        if (ctx && !list) throw new Error(say("pickSpaces"));
        return onInstall({ running, ...(list ? { list } : {}) });
      }}
      onClose={onClose}
    >
      <div className="plugins-confirm">
        {ctx
          ? (
            <SeenPick
              ctx={ctx}
              on="pluginInstall"
              {...(list ? { value: list } : {})}
              onChange={setList}
              guests={say("seenGuests")}
              {...(forAll && forSome ? {} : { which: forAll ? "all" : "some" })}
              {
                // Less those that have one of their own.
                ...(shown.taken
                  ? { start: [ALL, OUT, ...shown.taken.map((space) => `${OUT}${space}`)] }
                  : {})
              }
            />
          )
          : null}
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
        <dd>{chargeSaid(charge, shown.adds.workflows)}</dd>
      </div>
    ))}
  </dl>
);

/** One plugin's screen, as it's drawn. */
export function PluginScreen(
  { shown, space, seen, busy, refused, onAsk, onTake }: {
    shown: Shown;
    /** The page it's on. */
    space: string;
    /** Who sees it, to be changed (spaces' `SeenBy`). */
    seen?: ReactNode;
    /** The part being taken. */
    busy?: string;
    /** Why that didn't work. */
    refused?: string;
    onAsk(what: "install" | "update" | "remove"): void;
    onTake(part: string): void;
  },
): ReactNode {
  const { state, manage, offered, problems, answers, update, offers } = shown;
  const at = space === ORG ? [] : [`in=${encodeURIComponent(space)}`];
  const page = (kind: string, id?: string, query = at.map((one) => `?${one}`).join("")) =>
    id === undefined ? {} : { href: `/${kind}/${encodeURIComponent(id)}${query}` };
  const integrations = placePath(space, "tools");
  const about = [
    shown.maker ? say("by", { maker: shown.maker }) : "",
    say("version", { version: shown.version }),
  ].filter(Boolean).join(" · ");
  const { adds, reaches } = shown;
  const rest = update?.version === shown.version;
  return (
    <section className="plugins-one" aria-label={shown.title}>
      <header className="plugins-head">
        <Mark icon={shown.icon} size={22} />
        <div className="plugins-text">
          <h2>{shown.title}</h2>
          {shown.description ? <p className="plugins-about">{sayText(shown.description)}</p> : null}
          <span className="plugins-meta">
            <StateBadge state={state} />
            {seen}
            <span>{about}</span>
          </span>
        </div>
        {offered && manage && state === "offered"
          ? (
            <Button
              variant="primary"
              disabled={problems.length > 0}
              onClick={() => onAsk("install")}
            >
              {say("install")}
            </Button>
          )
          : null}
        {manage && state !== "offered"
          ? <Button variant="ghost" onClick={() => onAsk("remove")}>{say("remove")}</Button>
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
        ? (
          <Notice tone="neutral" icon="lock">
            {say(space === ORG ? "managersOrg" : "managersInstall")}
          </Notice>
        )
        : null}
      {!manage && shown.in && forOf(space, shown) === "more"
        ? (
          <Notice tone="neutral" icon="lock">
            {say(shown.in.includes(ALL) ? "orgChanges" : "othersChange")}
          </Notice>
        )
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
            title={rest ? undefined : say("newer")}
            action={
              <Button
                size="sm"
                variant="primary"
                disabled={problems.length > 0}
                onClick={() => onAsk("update")}
              >
                {say(rest ? "rest" : "update")}
              </Button>
            }
          >
            {rest
              ? say("restNote", {
                parts: formatList(
                  update.adds.map(({ kind, name }) => `${name} (${kindSaid(kind)})`),
                ),
              })
              : say("newerNote", { version: update.version, installed: shown.version })}
          </Notice>
        )
        : null}
      {refused ? <Notice tone="destructive" role="alert">{refused}</Notice> : null}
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
      {adds.agents.length + adds.skills.length + adds.workflows.length + adds.routines.length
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
            {adds.workflows.map((one) => (
              <Item
                key={`workflow:${one.name}`}
                kind={say("kindWorkflow")}
                icon="check-circle"
                name={one.name}
                about={[
                  say("workflowHas", { columns: formatList(one.columns) }),
                  one.fields.length
                    ? say("workflowFields", { fields: formatList(one.fields.map((f) => f.name)) })
                    : "",
                ].filter(Boolean).join(". ")}
                {...page("workflow", one.id)}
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
                  {...(one.id ? { href: `${integrations}&item=${one.id}` } : {})}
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
