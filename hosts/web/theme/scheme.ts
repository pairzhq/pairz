/**
 * Light or dark, as the person chooses (System, Light, Dark): kept in a
 * cookie, `pairz-scheme`, beside the page's language, so the server draws the
 * page in it from the first paint (`<html data-theme>`, see server.ts), and
 * set on the page at once when they change it. System follows the device.
 * A theme without a dark side is light whatever is chosen.
 */
export type Scheme = "system" | "light" | "dark";

/** The cookie that keeps it. */
export const SCHEME_COOKIE = "pairz-scheme";

/** The scheme a request's cookies choose, if they choose light or dark. */
export function schemeOfCookies(cookie: string | null | undefined): "light" | "dark" | undefined {
  const match = /(?:^|;\s*)pairz-scheme=(light|dark)(?:;|$)/.exec(cookie ?? "");
  return match ? match[1] as "light" | "dark" : undefined;
}

/** The scheme chosen in this browser (System when none is). */
export function chosenScheme(): Scheme {
  if (typeof document === "undefined") return "system";
  return schemeOfCookies(document.cookie) ?? "system";
}

/** Chooses a scheme: the page takes it now, and every page after it, here. */
export function chooseScheme(scheme: Scheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (scheme === "system") {
    delete root.dataset.theme;
    document.cookie = `${SCHEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
    return;
  }
  root.dataset.theme = scheme;
  document.cookie = `${SCHEME_COOKIE}=${scheme}; path=/; max-age=31536000; samesite=lax`;
}

/** The page in the scheme chosen here, when its first paint wasn't (a page the service worker kept). */
export function keepScheme(): void {
  if (typeof document === "undefined") return;
  const scheme = chosenScheme();
  if (scheme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = scheme;
}
