/**
 * What a space's page and the org's share (see space.tsx and org.tsx): under
 * the page's header, its tabs, each a link: the one the address asks for
 * (`?tab=computer`), the first otherwise. A tab with sections (its settings,
 * its computers) shows them around the one asked for (`?tab=billing` opens
 * Settings at Billing; see sections.tsx). The View shown gets the place
 * (`{ _id }`: the space, or `*`) and hints `{ in, mode: "page", query }`, the
 * address's query, with what the page adds (the org's, the person's standing),
 * and, where the org's tab lists by space (`bySpace`), the one chosen (by-space.tsx).
 * And what either shows while it loads, or to someone whose page it isn't.
 */
import type { ReactNode } from "react";
import {
  Button,
  EmptyState,
  go,
  ItemBack,
  ItemsOf,
  LazyView,
  Page,
  pageItems,
  Skeleton,
  Tabs,
  Title,
  withQuery,
} from "../../../../hosts/web/mod.ts";
import { placePath } from "../places.ts";
import { ORG } from "../reach.ts";
import { BySpace } from "./by-space.tsx";
import { TabSections } from "./sections.tsx";
import { chosen, partNamed, sectionOf, type ShownTab } from "./tabs.ts";
import { say } from "./words.ts";

/** A page's tabs, and what the one open shows. */
export function PageTabs(
  { place, name, tabs, query, counts = {}, hints = {} }: {
    /** The space, or `*`, the org. */
    place: string;
    name: string;
    tabs: ShownTab[];
    /** The address's. */
    query: Record<string, string>;
    /** What waits on someone, by tab or section (who asked to join). */
    counts?: Record<string, number>;
    /** Hints every View gets here, beside the page's own. */
    hints?: Record<string, unknown>;
  },
): ReactNode {
  const tab = chosen(tabs, query.tab);
  if (!tab) {
    return (
      <EmptyState icon="info" title={say("nothingHere")} className="space-empty">
        {say("nothingHereAbout")}
      </EmptyState>
    );
  }
  const section = sectionOf(tab, query.tab);
  const part = section ?? tab;
  // The space chosen on the org's page stays chosen from one of its tabs to another.
  const space = place === ORG && query.space ? query.space : undefined;
  const path = (key: string, chose?: boolean) => withQuery(placePath(place, key, chose), { space });
  const own = !section && tab.sections.length > 0;
  const countOf = (t: ShownTab) =>
    (counts[t.key] ?? 0) + t.sections.reduce((n, s) => n + (counts[s.key] ?? 0), 0);
  const item = (
    <>
      {place === ORG && part.bySpace && !query.item
        ? (
          <BySpace
            {...(space ? { space } : {})}
            onChange={(space) =>
              go(withQuery(placePath(place, part.key, own), { space }), { replace: true })}
          />
        )
        : null}
      <TabItem
        part={part}
        path={path(part.key, own)}
        query={query}
        place={place}
        hints={{ ...hints, ...(space && part.bySpace ? { space } : {}) }}
      />
    </>
  );
  return (
    <>
      <Tabs
        label={say("tabsOf", { name })}
        variant="line"
        className="space-tabs"
        value={tab.key}
        panel="space-tab"
        onChange={(key) => go(path(key))}
        tabs={tabs.map((t) => ({
          value: t.key,
          label: t.title,
          ...(t.icon ? { icon: t.icon } : {}),
          ...(countOf(t) ? { count: countOf(t) } : {}),
          href: path(t.key),
        }))}
      />
      <div
        id="space-tab"
        role="tabpanel"
        className="space-tab"
        data-tab={part.key}
      >
        {tab.sections.length
          ? (
            <TabSections
              tab={tab}
              {...(section ? { section } : {})}
              picked={!!partNamed(tab, query.tab) || query.open === "1"}
              menu={tab.menu ?? "top"}
              href={(key) => path(key, key === tab.key)}
              back={path(tab.key)}
              onPick={(key) => go(path(key, key === tab.key))}
              counts={counts}
            >
              {item}
            </TabSections>
          )
          : item}
      </div>
    </>
  );
}

/**
 * A tab's (or section's) View on the page, with its item when the address
 * names one (`&item=`): the item, with Back to the list above it.
 */
function TabItem(
  { part, path, query, place, hints }: {
    part: ShownTab;
    path: string;
    query: Record<string, string>;
    place: string;
    hints: Record<string, unknown>;
  },
): ReactNode {
  const item = query.item || undefined;
  const items = pageItems(path, item);
  return (
    <ItemsOf value={items}>
      {item ? <ItemBack to={part.title} onBack={items.back} /> : null}
      {part.view
        ? (
          <LazyView
            kind={part.view}
            item={{ _id: place }}
            hints={{ ...hints, in: place, mode: "page", query, ...(item ? { item } : {}) }}
          />
        )
        : null}
    </ItemsOf>
  );
}

/** A page whose place isn't read yet. */
export const PageLoading = ({ children }: { children?: ReactNode }): ReactNode => (
  <Page title={<Skeleton width={220} height={30} />} width="lg" className="space-page">
    {children}
    <div className="space-loading" aria-busy="true">
      <Skeleton height={40} width="70%" />
      <Skeleton height={64} radius="xl" />
      <Skeleton height={64} radius="xl" />
    </div>
  </Page>
);

/** A page that isn't theirs, said calmly, with the way home. */
export const NotTheirs = (
  { title, heading, children }: { title: string; heading: string; children: ReactNode },
): ReactNode => (
  <div className="space-missing">
    <Title text={title} />
    <EmptyState
      icon="lock"
      heading="h1"
      title={heading}
      action={<Button variant="primary" icon="compose" href="/">{say("goHome")}</Button>}
    >
      {children}
    </EmptyState>
  </div>
);
