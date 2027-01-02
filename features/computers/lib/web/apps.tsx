/**
 * A space's Apps (kind `computer.apps`, its Apps tab, item `{ _id }`, the
 * space; the org's, `"*"`, those of every space the person is in, or of the
 * one picked there, `hints.space`, each row saying its space): what was
 * published from its computers, the latest first, each a row
 * with its name (its job's, else the one it's published under), where it is,
 * who published it and when. One opens as an item of the tab (`hints.item`,
 * its preview: its own address, Back to the list), on its own screen
 * (app.tsx): its addresses, logs and variables. What isn't published yet is
 * a preview, on its computer. With none yet, it says how one comes. In a side
 * panel, the same, compact.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Card,
  CopyButton,
  EmptyState,
  Icon,
  ItemLink,
  Notice,
  Skeleton,
  Time,
} from "../../../../hosts/web/mod.ts";
import type { Team } from "../../../chat/contract.ts";
import { nameOf as personName, namesIn, type Reached } from "../../../spaces/contract.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";
import type { Computer } from "../../collections/computer.ts";
import type { Desk } from "../../collections/desk.ts";
import type { Preview } from "../../collections/preview.ts";
import { App, appName, appUrl } from "./app.tsx";
import { kindsIn } from "./kinds.ts";
import { machineOf, namedOf } from "./names.ts";
import { shown } from "./previews.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

export const appsView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = typeof ctx.hints.space === "string"
    ? ctx.hints.space
    : item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const previews = ctx.db.collection("preview").query<Preview[]>("here", { in: id }).value;
  const compact = ctx.hints.mode === "panel";
  const opened = typeof ctx.hints.item === "string" ? ctx.hints.item : undefined;
  const apps = previews?.filter((p) => p.name)
    .sort((a, b) => (b.published ?? b.at).localeCompare(a.published ?? a.at));
  return (
    <div className={`apps${compact ? " apps-compact" : ""}`} aria-busy={!apps || undefined}>
      <style href="computers-web" precedence="pairz">{STYLE}</style>
      {!apps
        ? [0, 1].map((i) => <Skeleton key={i} height={compact ? 64 : 72} radius="lg" />)
        : opened
        ? openedApp(apps.find((p) => p._id === opened), ctx)
        : (
          <Apps
            apps={apps}
            names={namesIn(ctx, apps.map((p) => `person:${p.by}`))}
            seen={(p) => <SeenTag ctx={ctx} value={[p.space]} here={id} />}
          />
        )}
    </div>
  );
};

/** One app, with what its screen needs of its space: the computer it runs on, and who's who. */
function openedApp(
  app: Preview | undefined,
  ctx: ViewContext<ReactNode>,
): ReactNode {
  if (!app) return <Notice tone="neutral" icon="globe">{say("appGone")}</Notice>;
  const id = app.space;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const desks = ctx.db.collection("desk").query<Desk[]>("here", { in: id }).value;
  const mine = ctx.db.collection("computer").query<Computer[]>("mine", {}).value;
  const team = ctx.db.collection("thread").query<Team>("agents", { in: id }).value;
  const { kindOf } = kindsIn(ctx);
  if (!spaces || !desks || !mine || !kindOf) return <Skeleton height={320} radius="xl" />;
  const desk = desks.find((d) => d.computer === app.computer);
  const me = ctx.viewer?.name;
  const names = namesIn(ctx, [
    `person:${app.by}`,
    ...(app.who.startsWith("person:") ? [app.who] : []),
    ...(desk ? [desk.owner] : []),
  ]);
  return (
    <App
      key={app._id}
      app={app}
      write={!!spaces.find((s) => s._id === id)?.can.includes("write")}
      {...(desk
        ? {
          desk,
          computer: machineOf(desk, mine),
          ...(kindOf[desk.computer] ? { kind: kindOf[desk.computer] } : {}),
          ...(desk.owner === me ? {} : { theirs: personName(desk.owner, names) }),
        }
        : {})}
      me={me}
      agents={namedOf(team?.agents)}
      names={names}
      call={ctx.call}
    />
  );
}

function Apps(
  { apps, names, seen }: {
    apps: Preview[];
    names: Record<string, string>;
    /** What a row says of its space, where it isn't the page's. */
    seen(app: Preview): ReactNode;
  },
): ReactNode {
  if (!apps.length) {
    return (
      <EmptyState icon="globe" tone="primary" title={say("appsNone")}>
        {say("appsNoneAbout")}
      </EmptyState>
    );
  }
  return (
    <ul className="jobs-list" aria-label={say("apps")}>
      {apps.map((p) => {
        const url = appUrl(p);
        return (
          <Card key={p._id} as="li" padding="none" className="preview">
            <div className="preview-row">
              <span className="preview-icon" aria-hidden="true">
                <Icon name="globe" size={15} />
              </span>
              <div className="preview-text">
                <ItemLink item={p._id} className="preview-name">{appName(p)}</ItemLink>
                {url
                  ? (
                    <a className="preview-url" href={url} target="_blank" rel="noopener noreferrer">
                      {shown(url)}
                      <Icon name="external" size={13} />
                    </a>
                  )
                  : null}
                <p className="preview-meta">
                  {say.nodes("appPublished", {
                    name: personName(p.by, names),
                    time: <Time at={p.published ?? p.at} />,
                  })}
                </p>
                {seen(p)}
              </div>
              <div className="preview-actions">
                {url
                  ? <CopyButton text={url} label={say("publishedCopy", { address: shown(url) })} />
                  : null}
              </div>
            </div>
          </Card>
        );
      })}
    </ul>
  );
}
