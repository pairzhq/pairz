/**
 * A space in the side panel beside a chat (kind `space.panel`, the web
 * shell's `panel`): its name, a link to its page, and its tabs, compact:
 * the same Views as on its page, with hints `{ in, mode: "panel" }`, each
 * read only once chosen (and kept while the panel is open, so a terminal
 * keeps what it showed). A tab with sections (its settings, its computer)
 * shows them as tabs of its own under it. The tab (or section) last chosen
 * opens next time. Where tabs don't all fit, the others show as icons.
 *
 * An item a tab opens (a computer, an integration: see items.tsx) shows in
 * its place, with Back, and the address of the page beside says so
 * (`?panel=<part>&item=<id>`): a reload or a copied link opens the panel there.
 */
import { type ReactNode, useEffect, useId, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Avatar,
  Icon,
  IconButton,
  keep,
  kept,
  LazyView,
  Skeleton,
  Tabs,
} from "../../../../hosts/web/mod.ts";
import type { Reached } from "../../contract.ts";
import STYLE from "./style.css.ts";
import { TabSections } from "./sections.tsx";
import { chosen, partsOf, sectionOf, type ShownTab, spacePath, tabsOf } from "./tabs.ts";
import {
  ItemBack,
  ItemsOf,
  panelItems,
  usePanelAsk,
  withQuery,
} from "../../../web-shell/lib/web/items.tsx";
import { ownersOf, spaceName } from "./who.ts";
import { say } from "./words.ts";
import { namesIn } from "../names.ts";

export const spacePanelView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;
  if (spaces === undefined) {
    return (
      <div className="space-panel" aria-busy="true">
        {style}
        <div className="space-panel-head">
          <Skeleton width={160} height={22} />
        </div>
      </div>
    );
  }
  const space = spaces.find((s) => s._id === id);
  if (!space) {
    return (
      <div className="space-panel space-panel-missing">
        {style}
        <p>{say("panelMissing")}</p>
      </div>
    );
  }
  return (
    <>
      {style}
      <SpacePanel
        space={space}
        tabs={tabsOf(ctx.resources.spaceTabs)}
        viewer={ctx.viewer?.name}
        names={namesIn(ctx, ownersOf([space], ctx.viewer?.name))}
      />
    </>
  );
};

function SpacePanel(
  { space, tabs, viewer = "", names }: {
    space: Reached;
    tabs: ShownTab[];
    viewer?: string;
    names: Record<string, string>;
  },
): ReactNode {
  const key = `pairz-space-panel-tab:${viewer}`;
  // The address asks for a part and its item (a link to it, Back, Forward); else, the last chosen.
  const ask = usePanelAsk();
  const [asked, setAsked] = useState(() => ask.part ?? kept(key) ?? undefined);
  useEffect(() => {
    if (ask.part) setAsked(ask.part);
  }, [ask.part]);
  const tab = chosen(tabs, asked);
  const section = sectionOf(tab, asked);
  // What's shown: the tab's own View, or its section; and its item, when the address names one.
  const shown = section ?? tab;
  const item = shown && ask.part === shown.key ? ask.item : undefined;
  const [opened, setOpened] = useState<string[]>(() => shown ? [shown.key] : []);
  useEffect(() => {
    if (shown && !opened.includes(shown.key)) setOpened([...opened, shown.key]);
  }, [shown?.key]);
  const pick = (next: string) => {
    // Another part (or this one's list again): the item shown closes, as Back closes it.
    if (ask.part) panelItems(ask.part, ask.item).back();
    setAsked(next);
    keep(key, next);
  };
  const id = useId();
  const personal = space.kind === "personal";
  const name = spaceName(space, viewer, names);
  return (
    <section className="space-panel" aria-label={say("panelLabel", { name })}>
      <header className="space-panel-head">
        {personal
          ? (
            <span className="space-panel-mark">
              <Icon name="person" size={14} />
            </span>
          )
          : <Avatar name={space.name} kind="space" size={26} />}
        <div className="space-panel-titles">
          <h2>{name}</h2>
          <span>{personal ? say("justYou") : say("sharedSpace")}</span>
        </div>
        <IconButton
          icon="external"
          label={say("openPage", { name })}
          size="sm"
          href={withQuery(spacePath(space._id, shown?.key, shown?.key === tab?.key), { item })}
        />
      </header>
      {tabs.length > 1
        ? (
          <Tabs
            label={say("tabsOf", { name })}
            className="space-panel-tabs"
            value={tab?.key ?? ""}
            panel={`${id}-tab`}
            onChange={pick}
            tabs={tabs.map((t) => ({
              value: t.key,
              label: <span className="space-panel-tab-label">{t.title}</span>,
              ...(t.icon ? { icon: t.icon } : {}),
              title: t.title,
            }))}
          />
        )
        : null}
      <div id={`${id}-tab`} role="tabpanel" className="space-panel-body">
        {tabs.map((t) => {
          // Each part read once chosen, then kept (hidden) while the panel stays.
          const parts = partsOf(t).filter((p) => opened.includes(p.key));
          if (!parts.length) return null;
          const views = parts.map((p) => {
            const its = p.key === shown?.key ? item : undefined;
            const items = panelItems(p.key, its);
            return (
              <div key={p.key} className="space-panel-tab" hidden={p.key !== shown?.key}>
                <ItemsOf value={items}>
                  {/* The list stays as it was (read, scrolled) while one of its items shows. */}
                  <div hidden={!!its}>
                    <LazyView
                      kind={p.view!}
                      item={{ _id: space._id }}
                      hints={{ in: space._id, mode: "panel" }}
                    />
                  </div>
                  {its
                    ? (
                      <div className="space-item">
                        <ItemBack to={p.title} onBack={items.back} />
                        <LazyView
                          kind={p.view!}
                          item={{ _id: space._id }}
                          hints={{ in: space._id, mode: "panel", item: its }}
                        />
                      </div>
                    )
                    : null}
                </ItemsOf>
              </div>
            );
          });
          return (
            <div key={t.key} className="space-panel-part" hidden={t.key !== tab?.key}>
              {t.sections.length
                ? (
                  <TabSections
                    tab={t}
                    {...(t.key === tab?.key && section ? { section } : {})}
                    picked
                    menu="top"
                    onPick={(next) => next === shown?.key && !item ? undefined : pick(next)}
                  >
                    {views}
                  </TabSections>
                )
                : views}
            </div>
          );
        })}
      </div>
    </section>
  );
}
