/**
 * The org's page (kind `org`, at `/org`), where the app serves many orgs:
 * its name and face, your standing there, then its sections, which front
 * ends add (the `orgSettings` resource: spaces' About and Members, usage's
 * Usage), each a tab the address says (`?tab=members`). A section's View
 * gets item `{ _id }` (the org's id) and hints `{ org, role, staff, mode }`;
 * each shows only to the roles it names (staff see them all), and one that only
 * some orgs have (`when`), once this one says it does. A section opens
 * its items in its place (`&item=`, hint `item`), with Back to its list above
 * it (the web shell's `ItemLink`). Owners and
 * admins run it from here; the others see what it is, and who's in it.
 */
import { type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Badge,
  Button,
  EmptyState,
  go,
  Icon,
  ItemBack,
  ItemsOf,
  LazyView,
  Notice,
  Page,
  pageItems,
  Skeleton,
  Tabs,
  Title,
} from "pairz/web";
import { orgName, useOrgs } from "./orgs.ts";
import { type OrgSection, runs, useStanding } from "pairz/features/web-shell/contract";
import { chosenSection, sectionsOf, standingName } from "./lists.ts";
import { OrgFace, style } from "./switcher.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const orgView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    {style}
    <OrgPage
      given={ctx.resources.orgSettings}
      tab={(ctx.hints.query as Record<string, string> | undefined)?.tab}
      item={(ctx.hints.query as Record<string, string> | undefined)?.item || undefined}
      call={ctx.call}
    />
  </>
);

/** The section's address. */
const tabPath = (key: string) => `/org?tab=${encodeURIComponent(key)}`;

/** What this org says of the sections only some orgs have, by the Action each names. */
function useHas(given: unknown, call: Call, ready: boolean): Record<string, boolean> {
  const [has, setHas] = useState<Record<string, boolean>>({});
  const asks = [
    ...new Set(
      Object.values((given ?? {}) as Record<string, OrgSection | null>)
        .flatMap((section) => section?.when ? [section.when] : []),
    ),
  ].join(" ");
  useEffect(() => {
    if (!ready || !asks) return;
    for (const when of asks.split(" ")) {
      call<boolean>(when, {}).catch(() => false)
        .then((yes) => setHas((now) => ({ ...now, [when]: yes === true })));
    }
  }, [ready, asks]);
  return has;
}

function OrgPage(
  { given, tab, item, call }: { given: unknown; tab?: string; item?: string; call: Call },
): ReactNode {
  const orgs = useOrgs();
  const ready = orgs.status === "ready";
  const standing = useStanding(call, ready);
  const has = useHas(given, call, ready);
  if (orgs.status === "none") {
    return (
      <div className="pairz-org-missing">
        <Title text={say("organization")} />
        <EmptyState icon="building" heading="h1" title={say("oneOrg")}>
          {say("oneOrgAbout")}
        </EmptyState>
      </div>
    );
  }
  const wanted = tab
    ? ((given ?? {}) as Record<string, OrgSection | null>)[tab] ?? undefined
    : undefined;
  // Sent to a section this org may have: it says, before another is shown in its place.
  const asking = wanted?.when !== undefined && has[wanted.when] === undefined;
  if (!ready || !standing || asking) {
    return (
      <Page title={<Skeleton width={200} height={30} />} width="lg">
        <div className="pairz-org-loading" aria-busy="true">
          <Skeleton height={36} width="60%" />
          <Skeleton height={72} radius="xl" />
          <Skeleton height={72} radius="xl" />
        </div>
      </Page>
    );
  }
  const here = orgs.here;
  if (!here) {
    return (
      <div className="pairz-org-missing">
        <Title text={say("organization")} />
        <EmptyState
          icon="building"
          heading="h1"
          title={say("notInOrg")}
          action={<Button variant="primary" href="/">{say("goHome")}</Button>}
        >
          {say("chooseOrg")}
        </EmptyState>
      </div>
    );
  }
  const name = orgName(here);
  const sections = sectionsOf(given, standing, has);
  const section = chosenSection(sections, tab);
  const items = pageItems(tabPath(section?.key ?? ""), item);
  // Sent to a section that isn't theirs (a link in a message, for everyone): said, not silent.
  const heldBack = tab && !wanted?.when && !sections.some((s) => s.key === tab)
    ? wanted?.title
    : undefined;
  const personal = here.kind === "personal";
  return (
    <Page
      title={name}
      width="lg"
      className="pairz-org-page"
      leading={<OrgFace org={here} person={orgs.value.person} size={44} />}
      badges={
        <>
          <Badge variant="outline">{personal ? say("personalOrg") : say("teamOrg")}</Badge>
          {standing.staff
            ? (
              <Badge tone="warning">
                <Icon name="shield" size={12} />
                {say("staffAccess")}
              </Badge>
            )
            : null}
          {standing.role
            ? <Badge tone={runs(standing) ? "primary" : "neutral"}>{standingName(standing)}</Badge>
            : null}
        </>
      }
      description={standing.staff
        ? say("orgAboutStaff", { name: here.name })
        : personal
        ? say("orgAboutPersonal")
        : runs(standing)
        ? say("orgAboutRuns", { name: here.name })
        : standing.role === "guest"
        ? say("orgAboutGuest", { name: here.name })
        : say("orgAboutMember", { name: here.name })}
    >
      <Title text={section ? say("orgSection", { name, section: section.title }) : name} />
      {heldBack
        ? (
          <Notice tone="info" className="pairz-org-held">
            {say("heldBack", { section: heldBack })}
          </Notice>
        )
        : null}
      {sections.length
        ? (
          <>
            <Tabs
              label={say("orgSettingsOf", { name })}
              variant="line"
              className="pairz-org-tabs"
              value={section?.key ?? ""}
              panel="pairz-org-section"
              onChange={(key) => go(tabPath(key))}
              tabs={sections.map((s) => ({
                value: s.key,
                label: s.title,
                ...(s.icon ? { icon: s.icon } : {}),
                href: tabPath(s.key),
              }))}
            />
            <div
              id="pairz-org-section"
              role="tabpanel"
              className="pairz-org-section"
              data-section={section?.key}
            >
              {section
                ? (
                  <ItemsOf value={items}>
                    {item ? <ItemBack to={section.title} onBack={items.back} /> : null}
                    <LazyView
                      key={section.key}
                      kind={section.view}
                      item={{ _id: here.id }}
                      hints={{
                        org: here,
                        role: standing.role,
                        staff: standing.staff,
                        mode: "page",
                        ...(item ? { item } : {}),
                      }}
                      fallback={
                        <div className="pairz-org-loading" aria-busy="true">
                          <Skeleton height={64} radius="xl" />
                          <Skeleton height={64} radius="xl" />
                        </div>
                      }
                    />
                  </ItemsOf>
                )
                : null}
            </div>
          </>
        )
        : (
          <EmptyState icon="settings" title={say("nothingToSet")}>
            {say("nothingToSetAbout")}
          </EmptyState>
        )}
    </Page>
  );
}
