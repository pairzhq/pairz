/**
 * The org's page (kind `org`, at `/org`): a space's page, of the whole org.
 * Its header (its name and face, what kind it is, the person's standing in
 * it), then its tabs (page.tsx), those front ends add for the org (`tabs`):
 * its overview first, then what they show of every space, and its Settings. A
 * tab shows only to the roles it names (staff see them all), one that only
 * some orgs have (`when`), once this one says it does, and one that lists what
 * spaces have (`several`), once there's more than one. Their Views get
 * the item `{ _id: "*" }` and, beside a page's hints, `{ org, role, staff }`.
 * In an app that serves one org, the org is the app. Guests work only in the
 * spaces they're invited to: the page says it isn't theirs.
 */
import { type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Avatar, Badge, Icon, Logo, Notice, Page, Title } from "../../../../hosts/web/mod.ts";
import {
  inOrg,
  type OrgHere,
  orgRoleName,
  runs,
  type Standing,
  useOrg,
} from "../../../web-shell/contract.ts";
import type { Seeing } from "../../collections/space.ts";
import type { PageTab } from "../../contract.ts";
import { ORG } from "../reach.ts";
import { NotTheirs, PageLoading, PageTabs } from "./page.tsx";
import STYLE from "./style.css.ts";
import { givenTab, type ShownTab, tabsOf } from "./tabs.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const orgView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    <style href="spaces-web" precedence="pairz">{STYLE}</style>
    <OrgPage
      given={ctx.resources.tabs}
      orgs={ctx.resources.orgs}
      several={ctx.db.collection("space").query<Seeing>("seeing", {}).value?.several}
      query={(ctx.hints.query ?? {}) as Record<string, string>}
      viewer={ctx.viewer}
      call={ctx.call}
    />
  </>
);

/** What the org is called where it shows: someone's own isn't a name they gave. */
export const orgName = (org: Pick<OrgHere, "name" | "kind">): string =>
  org.kind === "personal" ? say("personalOrg") : org.name;

/** The org's face: a team's own; someone's own, them; the app's, its mark. */
export const OrgFace = (
  { org, viewer, size, className }: {
    org: OrgHere;
    viewer?: string;
    size: number;
    className?: string;
  },
): ReactNode =>
  org.kind === "app"
    ? <Logo size={size} className={className} />
    : org.kind === "personal"
    ? <Avatar name={viewer || org.name} size={size} className={className} />
    : <Avatar name={org.name} kind="org" size={size} tint={org.id} className={className} />;

/** What this org says of the tabs only some orgs have, by the Action each names. */
function useHas(given: unknown, call: Call, ready: boolean): Record<string, boolean> {
  const [has, setHas] = useState<Record<string, boolean>>({});
  const asks = [
    ...new Set(
      Object.values((given ?? {}) as Record<string, PageTab | null>)
        .flatMap((tab) => tab?.when ? [tab.when] : []),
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
  { given, orgs, several, query, viewer, call }: {
    given: unknown;
    orgs: unknown;
    /** Whether it has several spaces, once that's read. */
    several?: boolean;
    query: Record<string, string>;
    viewer?: ViewContext<ReactNode>["viewer"];
    call: Call;
  },
): ReactNode {
  const here = useOrg(orgs, call);
  const theirs = inOrg(here?.standing);
  const has = useHas(given, call, theirs);
  const wanted = givenTab(given, ORG, query.tab);
  // Sent to a tab this org may have: it says, before another is shown in its place.
  const asking = theirs && wanted?.when !== undefined && has[wanted.when] === undefined;
  if (!here || asking || several === undefined) return <PageLoading />;
  if (!theirs) {
    return (
      <NotTheirs title={say("organization")} heading={say("notYourOrg")}>
        {say("notYourOrgAbout")}
      </NotTheirs>
    );
  }
  const { org, standing } = here;
  const tabs = tabsOf(given, ORG, { standing, has, several, asked: query.tab });
  // Sent to a tab that isn't theirs (a link in a message, for everyone): said, not silent.
  const shown = tabs.flatMap((t) => [t, ...t.sections]).some((t) => t.key === wanted?.key);
  const heldBack = wanted && !wanted.when && !shown ? wanted.title : undefined;
  return (
    <OrgShown
      org={org}
      standing={standing}
      tabs={tabs}
      heldBack={heldBack}
      query={query}
      viewer={viewer?.label ?? viewer?.name}
    />
  );
}

/** The org's page, as drawn for someone in it. */
export function OrgShown(
  { org, standing, tabs, heldBack, query, viewer }: {
    org: OrgHere;
    standing: Standing;
    tabs: ShownTab[];
    /** The tab they were sent to, by its title, that isn't theirs. */
    heldBack?: string;
    query: Record<string, string>;
    viewer?: string;
  },
): ReactNode {
  const name = orgName(org);
  return (
    <Page
      title={name}
      width="lg"
      className="space-page"
      leading={
        <OrgFace
          org={org}
          viewer={viewer}
          size={44}
          className="space-mark"
        />
      }
      badges={<Badges org={org} standing={standing} />}
      description={aboutIt(org, standing)}
    >
      <Title text={name} />
      {heldBack
        ? (
          <Notice tone="info" className="space-held">
            {say("heldBack", { tab: heldBack })}
          </Notice>
        )
        : null}
      <PageTabs
        place={ORG}
        name={name}
        tabs={tabs}
        query={query}
        hints={{ org, role: standing.role, staff: standing.staff }}
      />
    </Page>
  );
}

/** What kind of org it is (its name says it's someone's own), and the person's standing in it. */
function Badges({ org, standing }: { org: OrgHere; standing: Standing }): ReactNode {
  return (
    <>
      {org.kind === "team" ? <Badge variant="outline">{say("teamOrg")}</Badge> : null}
      {standing.staff
        ? (
          <Badge tone="warning">
            <Icon name="shield" size={12} />
            {say("staffAccess")}
          </Badge>
        )
        : null}
      {standing.role
        ? <Badge tone={runs(standing) ? "primary" : "neutral"}>{orgRoleName(standing.role)}</Badge>
        : null}
    </>
  );
}

/** The org in a line, for whoever reads it. */
const aboutIt = (org: OrgHere, standing: Standing): string =>
  standing.staff
    ? say("orgAboutStaff", { name: org.name })
    : org.kind === "personal"
    ? say("orgAboutPersonal")
    : runs(standing)
    ? say("orgAboutRuns", { name: org.name })
    : say("orgAboutMember", { name: org.name });
