/**
 * Partners (see collections/partner.ts): their links' names, what staff may
 * say of one, and the cookie that remembers whose link brought a browser.
 *
 * **The cookie** (`partner`) holds the link's name, and lasts 30 days from the
 * last link followed. It isn't signed: a name is public, and writing one by
 * hand does no more than following its link. What it says is checked when an
 * org is made (`org.create`): a name that's nobody's, or whose link ended
 * meanwhile, counts as none.
 *
 * The personal org made at sign-up leaves it, because the link is for a team's
 * org too, which the same person makes minutes or days later. The first team
 * org made uses it up, so orgs they make long after, for reasons of their own,
 * aren't the partner's. Someone invited to an org doesn't use it.
 */
import { invalid, type RouteContext } from "pairz";
import type { Partner } from "../collections/partner.ts";

type Cookies = RouteContext["cookies"];

// One plugin approved for a partner. Its comments are `//`: a doc comment would be a description
// its schema never had.
export interface PartnerPlugin {
  /** @pattern ^[a-z0-9][a-z0-9-]{0,63}$ */
  name: string;
  // That version exactly; none: any version of it.
  /** @pattern ^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$ */
  version?: string;
}

// A partner's share of what its orgs pay.
export interface PartnerTerms {
  /**
   * @minimum 0
   * @maximum 100
   */
  percent: number;
  // USD the app keeps of each payment first; none: nothing.
  /** @minimum 0 */
  keep?: number;
}

/**
 * A partner, as an org it brought is told of it (`directory.partner()`). Its terms are between
 * the app and the partner: an org's own people never see them.
 */
export type OrgPartner = {
  /** Its link's name, which is its id. */
  name: string;
  title: string;
  /** The plugin a new org gets, one of `plugins`; none: the app's own default. */
  plugin?: string;
  plugins: PartnerPlugin[];
  terms: PartnerTerms;
};

// What staff say of a partner, new or changed.
export interface PartnerSaid {
  /**
   * @minLength 1
   * @maxLength 80
   */
  title: string;
  plugin?: string;
  /** @maxItems 100 */
  plugins?: PartnerPlugin[];
}

/** The cookie: the name of the partner whose link brought this browser. */
const PARTNER = "partner";
const DAYS = 30;

/** A link's name: 2 to 40 lowercase letters, digits and hyphens, a hyphen never at an end. */
const NAME = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;

/** Names that would pass for the app itself, or for nobody. */
const RESERVED = new Set(
  ("admin administrator api app default help me new nobody none null official org orgs partner " +
    "partners root security signin signout signup staff support system team test undefined www")
    .split(" "),
);

/** A link's name as it's kept, however it's typed; undefined when it can't be one. */
export function partnerName(typed: string): string | undefined {
  const name = typed.trim().toLowerCase();
  return NAME.test(name) ? name : undefined;
}

/** The name staff give a new partner's link, or why it can't be. */
export function newPartnerName(typed: string): string {
  const name = partnerName(typed);
  if (!name) {
    throw invalid("A link's name is 2 to 40 letters, digits and hyphens, with no hyphen at an end");
  }
  if (RESERVED.has(name)) throw invalid(`“${name}” can't be a partner's link`);
  return name;
}

/**
 * A partner as its orgs are told of it. One its own people made (`own`) gives it no share: a
 * partner earns from who it brings, not from what it pays itself.
 */
export const toldOf = (partner: Partner, own = false): OrgPartner => ({
  name: partner._id,
  title: partner.title,
  ...(partner.plugin ? { plugin: partner.plugin } : {}),
  plugins: partner.plugins,
  terms: own ? { percent: 0 } : partner.terms,
});

/** What staff said of a partner, as it's kept, or why it can't be. */
export function saidOf({ title, plugin, plugins = [] }: PartnerSaid) {
  const called = title.trim();
  if (!called) throw invalid("A partner's title isn't blank");
  const names = plugins.map((p) => p.name);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice) throw invalid(`“${twice}” is approved twice: give it one version`);
  if (plugin !== undefined && !names.includes(plugin)) {
    throw invalid(`“${plugin}” isn't one of the partner's approved plugins`);
  }
  return { title: called, ...(plugin !== undefined ? { plugin } : {}), plugins };
}

/** Remembers whose link brought this browser: the last one followed. */
export const remember = (cookies: Cookies, partner: string): void =>
  cookies.set(PARTNER, partner, { days: DAYS });

/** Whose link brought this browser, as `org.create` takes it. */
export function broughtBy(cookies: Pick<Cookies, "get">): { partner?: string } {
  const partner = cookies.get(PARTNER);
  return partner ? { partner } : {};
}

/** The link is used up: a team's org was made from it. */
export function usedUp(cookies: Cookies): void {
  if (cookies.get(PARTNER) !== undefined) cookies.clear(PARTNER);
}
