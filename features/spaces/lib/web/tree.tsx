/**
 * The spaces in the sidebar, as a tree: the org first, a place like a space,
 * then each space, a link to its page, the one you're in tinted (on its page,
 * raised), and a fold at its end that shows what's under it (the
 * `spaceSidebar` resource's Views: its latest chats), read only once it's
 * unfolded. Where you work starts unfolded; what the person folds or unfolds,
 * this browser keeps. Archived spaces come last, apart, under an Archived
 * fold that starts folded (unless you're in one), quieter, each a link to its
 * page. An org's owners and admins reach every space in it: the tree lists
 * those they're in, and one they aren't in while they're there; the org's
 * Overview lists them all. Its guests, who work only in the spaces they're
 * invited to, have no row for the org, and make no spaces. Nor has an org of
 * one space: what all spaces see goes under that one.
 *
 * On the rail, the sidebar folded (`SpaceRail`): the same places in use, each
 * its face, a link to its page named beside it, marked the same way.
 */
import { type ReactNode, useId, useState } from "react";
import {
  Avatar,
  Icon,
  IconButton,
  keep,
  kept,
  LazyView,
  NavItem,
  RailItem,
} from "../../../../hosts/web/mod.ts";
import { inOrg, runs, useOrg } from "../../../web-shell/contract.ts";
import type { Member, Reached, SpaceSidebar } from "../../contract.ts";
import { nameOf } from "../names.ts";
import { ORG } from "../reach.ts";
import { NewSpace } from "./new-space.tsx";
import { OrgFace, orgName } from "./org.tsx";
import { isFor } from "./tabs.ts";
import { placePath } from "../places.ts";
import { listed, spaceName, theirsAlone } from "./who.ts";
import { say } from "./words.ts";

type Folds = Record<string, boolean>;
type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const foldsOf = (key: string): Folds => {
  try {
    const found = JSON.parse(kept(key) ?? "{}");
    return found && typeof found === "object" ? found as Folds : {};
  } catch {
    return {};
  }
};

/** The Archived fold's key among the folds kept. */
const ARCHIVED = "pairz:archived";

/** The person's standing in the org, as the tree lists places by it. */
function useRunning(joined: Member[], orgs: unknown, call: Call) {
  const here = useOrg(orgs, call);
  // Their own role, where they read it, is there before the org answers.
  const role = joined.find((m) => m.space === ORG)?.role ?? here?.standing.role;
  return {
    /** The org, once it's known to be theirs to open. */
    org: here && inOrg(here.standing) ? here.org : undefined,
    runs: runs({ role: role ?? null, staff: here?.standing.staff === true }),
    guest: !!here && !inOrg(here.standing),
  };
}

/**
 * Whether a space is the person's own, as the tree lists it: any they reach; for those who run
 * the org, those they're in, their Personal, and the one they work in now.
 */
const ownOf = (joined: Member[], viewer: string, runs: boolean, here?: string) => {
  const theirs = new Set(joined.map((m) => m.space));
  return (s: Reached) =>
    !runs || theirs.has(s._id) || (s.kind === "personal" && s.owner === viewer) || s._id === here;
};

/** What the tree and the rail hear of where the org is, and of the person's standing in it. */
type OfOrg = {
  /** The `orgs` resource, which says what the org is called now, in an app of many. */
  orgs?: unknown;
  /** Whether it has several spaces: a place of its own, over them. */
  several: boolean;
  /** How it asks the person's standing in the org (`org.me`). */
  call: Call;
};

export function SpaceTree(
  {
    spaces: reached,
    archived: shelved,
    joined = [],
    here,
    path,
    under,
    viewer,
    names,
    create,
    orgs,
    several,
    call,
  }: OfOrg & {
    spaces: Reached[];
    /** Those archived, listed apart. */
    archived: Reached[];
    /** The person's own memberships (their org role among them). */
    joined?: Member[];
    /** Where the person works. */
    here?: string;
    /** The address open. */
    path?: string;
    /** What a space shows under it, unfolded. */
    under: SpaceSidebar[];
    viewer: string;
    /** Whose other people's Personal spaces are, by name (`namesIn`). */
    names: Record<string, string>;
    create(name: string): Promise<void>;
  },
): ReactNode {
  const { org, runs, guest } = useRunning(joined, orgs, call);
  const row = several ? org : undefined;
  const mine = ownOf(joined, viewer, runs, here);
  const spaces = reached.filter(mine);
  const archived = shelved.filter(mine);
  const key = `pairz-spaces-open:${viewer}`;
  const [folds, setFolds] = useState(() => foldsOf(key));
  const fold = (space: string, open: boolean) => {
    const next = { ...folds, [space]: open };
    setFolds(next);
    keep(key, JSON.stringify(next));
  };
  return (
    <ul className="spaces">
      {row
        ? (
          <Row
            place={ORG}
            name={orgName(row)}
            title={say("orgHint", { name: orgName(row) })}
            face={<OrgFace org={row} viewer={viewer} size={22} />}
            here={false}
            path={path}
            open={folds[ORG] ?? true}
            fold={(open) => fold(ORG, open)}
            under={under}
          />
        )
        : null}
      {spaces.map((s) => (
        <Row
          key={s._id}
          place={s._id}
          name={spaceName(s, viewer, names)}
          title={s.kind === "personal" ? say("personalHint") : s.name}
          face={theirsAlone(s, viewer)
            ? <Avatar name={nameOf(s.owner ?? "", names)} size={22} />
            : s.kind === "personal"
            ? (
              <span className="spaces-personal">
                <Icon name="person" size={13} />
              </span>
            )
            : <Avatar name={s.name} kind="space" size={22} />}
          here={s._id === here}
          path={path}
          open={folds[s._id] ?? s._id === here}
          fold={(open) => fold(s._id, open)}
          under={under}
          all={guest || (!several && s.kind !== "personal")}
        />
      ))}
      {guest ? null : (
        <li>
          <NewSpace create={create} />
        </li>
      )}
      {archived.length
        ? (
          <Archived
            spaces={archived}
            open={folds[ARCHIVED] ?? archived.some((s) => s._id === here)}
            fold={(open) => fold(ARCHIVED, open)}
            here={here}
            path={path}
            viewer={viewer}
            names={names}
          />
        )
        : null}
    </ul>
  );
}

/** Archived spaces, apart and folded: quieter rows, each a link to its page. */
function Archived(
  { spaces, open, fold, here, path, viewer, names }: {
    spaces: Reached[];
    open: boolean;
    fold(open: boolean): void;
    here?: string;
    path?: string;
    viewer: string;
    names: Record<string, string>;
  },
): ReactNode {
  const id = useId();
  return (
    <li className="spaces-archived" data-open={open || undefined}>
      <NavItem
        quiet
        onClick={() => fold(!open)}
        leading={
          <span className="spaces-archived-icon">
            <Icon name="archive" size={14} />
          </span>
        }
        end={
          <span className="spaces-archived-end">
            <span className="spaces-archived-count">{spaces.length}</span>
            <Icon name="chevron" size={14} />
          </span>
        }
        aria-expanded={open}
        aria-controls={open ? id : undefined}
      >
        {say("archived")}
      </NavItem>
      {open
        ? (
          <ul
            id={id}
            className="spaces spaces-archived-list"
            aria-label={say("spacesUnder", { title: say("archived") })}
          >
            {spaces.map((s) => {
              const name = spaceName(s, viewer, names);
              return (
                <li key={s._id}>
                  <NavItem
                    quiet
                    href={placePath(s._id)}
                    current={path === placePath(s._id)
                      ? "page"
                      : s._id === here
                      ? "location"
                      : undefined}
                    title={say("nameArchived", { name })}
                    leading={theirsAlone(s, viewer)
                      ? <Avatar name={nameOf(s.owner ?? "", names)} size={20} />
                      : <Avatar name={s.name} kind="space" size={20} />}
                  >
                    {name}
                  </NavItem>
                </li>
              );
            })}
          </ul>
        )
        : null}
    </li>
  );
}

/**
 * A place in the tree, the org or a space: a link to its page, and, for what front ends show under
 * it (`spaceSidebar`, those for that kind of place), a fold.
 */
function Row(
  { place, name, title, face, here, path, open, fold, under: given, all = false }: {
    /** The space, or `*`, the org. */
    place: string;
    name: string;
    title: string;
    face: ReactNode;
    /** Whether the person works there. */
    here: boolean;
    path?: string;
    open: boolean;
    fold(open: boolean): void;
    under: SpaceSidebar[];
    /** What all spaces see goes under it too: there's no row for the org (its guests; one space). */
    all?: boolean;
  },
): ReactNode {
  const id = useId();
  const under = given.filter((u) => isFor(u, place));
  const what = listed(under.flatMap((u) => u.title ? [u.title] : []));
  return (
    <li className="spaces-item" data-open={open || undefined}>
      <div className="spaces-row">
        <NavItem
          href={placePath(place)}
          current={path === placePath(place) ? "page" : here ? "location" : undefined}
          title={title}
          leading={face}
        >
          {name}
        </NavItem>
        {under.length
          ? (
            <IconButton
              icon="chevron"
              label={what
                ? say(open ? "hideWhat" : "showWhat", { name, what })
                : say(open ? "hideIn" : "showIn", { name })}
              tooltip={false}
              size="sm"
              className="spaces-fold"
              aria-expanded={open}
              aria-controls={open ? id : undefined}
              onClick={() => fold(!open)}
            />
          )
          : null}
      </div>
      {open && under.length
        ? (
          <div id={id} className="spaces-under">
            {under.map((u) => (
              <LazyView
                key={u.view}
                kind={u.view}
                item={{ _id: place }}
                hints={{ in: place, ...(all ? { all } : {}), ...(path ? { path } : {}) }}
              />
            ))}
          </div>
        )
        : null}
    </li>
  );
}

/**
 * The places on the rail, the sidebar folded: the org, then the spaces in use that the tree lists,
 * each its face (Personal, a person's), a link to its page, named beside it; where they work
 * tinted, and its page raised. Archived spaces wait in the tree.
 */
export function SpaceRail(
  { spaces, joined = [], here, path, viewer, orgs, several, call }: OfOrg & {
    /** Those in use, in the sidebar's order. */
    spaces: Reached[];
    joined?: Member[];
    here?: string;
    path?: string;
    viewer: string;
  },
): ReactNode {
  const { org, runs } = useRunning(joined, orgs, call);
  const mine = ownOf(joined, viewer, runs, here);
  return (
    <ul className="spaces-rail" aria-label={say("spacesGroup")}>
      {org && several
        ? (
          <li>
            <RailItem
              href={placePath(ORG)}
              label={orgName(org)}
              current={path === placePath(ORG) ? "page" : undefined}
              leading={<OrgFace org={org} viewer={viewer} size={26} />}
            />
          </li>
        )
        : null}
      {spaces.filter(mine).map((s) => (
        <li key={s._id}>
          <RailItem
            href={placePath(s._id)}
            label={spaceName(s, viewer)}
            current={path === placePath(s._id) ? "page" : s._id === here ? "location" : undefined}
            leading={s.kind === "personal"
              ? (
                <span className="spaces-personal">
                  <Icon name="person" size={14} />
                </span>
              )
              : <Avatar name={s.name} kind="space" size={26} />}
          />
        </li>
      ))}
    </ul>
  );
}
