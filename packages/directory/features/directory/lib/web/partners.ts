/**
 * Partners in staff's console, as words: a partner's share and plugins as
 * people read them, and what staff type turned into what's asked for. Pure:
 * the directory has the last word on a link's name (see ../partners.ts).
 */
import { formatNumber } from "pairz/web/words";
import { dollarsOf } from "./codes.ts";
import type { PartnerPlugin, PartnerSaid, PartnerTerms } from "./orgs.ts";
import { say } from "./words.ts";

/** What the form holds, as typed: `plugins` a line each, `name` or `name@version`. */
export type PartnerForm = {
  partner: string;
  org: string;
  title: string;
  plugins: string;
  plugin: string;
  percent: string;
  keep: string;
};

/** A partner's link, at the page's own address. */
export const linkOf = (origin: string, partner: string): string => `${origin}/join/${partner}`;

/** Plugins as people type and read them, a line each. */
export const pluginLines = (plugins: PartnerPlugin[]): string =>
  plugins.map((p) => p.version ? `${p.name}@${p.version}` : p.name).join("\n");

/** Plugins typed a line each (or apart by commas). */
export const pluginsOf = (typed: string): PartnerPlugin[] =>
  typed.split(/[\n,]/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const at = line.indexOf("@");
    return at < 0
      ? { name: line }
      : { name: line.slice(0, at).trim(), version: line.slice(at + 1).trim() };
  });

/** What the form starts from: a partner as it is, or a new one on the app's own terms. */
export const formOf = (
  partner?: { partner: string; org: string; terms: PartnerTerms } & PartnerSaid,
  terms?: PartnerTerms,
): PartnerForm => {
  const share = partner?.terms ?? terms;
  return {
    partner: partner?.partner ?? "",
    org: partner?.org ?? "",
    title: partner?.title ?? "",
    plugins: pluginLines(partner?.plugins ?? []),
    plugin: partner?.plugin ?? "",
    percent: share ? String(share.percent) : "",
    keep: share?.keep ? String(share.keep) : "",
  };
};

/** What's asked of the directory, or why it can't be yet. */
export function partnerAsked(
  form: PartnerForm,
): (PartnerSaid & { partner: string; org: string; terms: PartnerTerms }) | { error: string } {
  const number = (typed: string) => Number(typed.trim().replace(/^\$\s*|\s*%$/g, ""));
  const partner = form.partner.trim().toLowerCase();
  const title = form.title.trim();
  if (!form.org) return { error: say("sayPartnerOrg") };
  if (!partner) return { error: say("sayPartnerName") };
  if (!title) return { error: say("sayPartnerTitle") };
  const plugins = pluginsOf(form.plugins);
  const percent = number(form.percent);
  if (!form.percent.trim() || !(percent >= 0 && percent <= 100)) {
    return { error: say("sayPercent") };
  }
  const keep = number(form.keep || "0");
  if (!(keep >= 0 && Number.isFinite(keep))) return { error: say("sayKeep") };
  return {
    partner,
    org: form.org,
    title,
    // One no longer approved can't be the default.
    ...(plugins.some((p) => p.name === form.plugin) ? { plugin: form.plugin } : {}),
    plugins,
    terms: { percent, ...(keep ? { keep } : {}) },
  };
}

/** A share, as people read it. */
export const termsSaid = (terms: PartnerTerms): string => {
  const percent = formatNumber(terms.percent / 100, {
    style: "percent",
    maximumFractionDigits: 2,
  });
  return terms.keep
    ? say("shareKeeping", { percent, keep: dollarsOf(terms.keep) })
    : say("share", { percent });
};
