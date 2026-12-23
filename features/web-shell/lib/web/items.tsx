/**
 * A page's items: a section's View lists things (a computer, an integration,
 * an app) and opens one in its place, with Back to the list, and an address
 * that says so, wherever it shows: a space's page and its side panel,
 * Settings (`/settings/<tab>?item=…`) and the org's page (`/org?tab=…&item=…`).
 *
 * - The View gets the item it shows as a hint, `item` (its own id for it,
 *   opaque here), and reads it in its body; without one, it shows its list.
 * - A link to an item is an `ItemLink` (or `useItems().open`), never a
 *   path of the View's own: it knows where the item goes (`?tab=…&item=…` on
 *   the page; `?panel=…&item=…` on the page the panel is beside).
 * - Opened in this page load, Back is the browser's Back, so both agree. On a
 *   reload or a copied link, Back stays where it is and only shows the list
 *   (the address loses its item, in place): never another page, never a
 *   conversation left behind.
 */
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { Button, go } from "../../../../hosts/web/mod.ts";
import { say } from "./words.ts";

/** What a section's View uses to open an item, and to know the one it shows. */
export type Items = {
  /** The item shown, if one is. */
  item?: string;
  /** Where an item is: a link's `href`. */
  href(item: string): string;
  /** Opens an item in place (a history step: Back comes back). */
  open(item: string): void;
  /** Back to the list. */
  back(): void;
};

const Shown = createContext<Items | undefined>(undefined);

/** The item a section shows, and how to open one; where nothing gives them (`ItemsOf`), links to nowhere new. */
export function useItems(): Items {
  return useContext(Shown) ?? NOWHERE;
}

const NOWHERE: Items = { href: () => "", open() {}, back() {} };

/** A link to an item: an address to copy or open elsewhere; a click opens it in place. */
export function ItemLink(
  { item, className, children, label }: {
    item: string;
    className?: string;
    label?: string;
    children: ReactNode;
  },
): ReactNode {
  const items = useItems();
  return (
    <a
      href={items.href(item)}
      className={className}
      aria-label={label}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (
          event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        ) {
          return;
        }
        event.preventDefault();
        items.open(item);
      }}
    >
      {children}
    </a>
  );
}

/** Gives a section's View what `useItems` answers. */
export function ItemsOf({ value, children }: { value: Items; children: ReactNode }): ReactNode {
  return <Shown.Provider value={value}>{children}</Shown.Provider>;
}

/** Back to a list, above the item shown: "‹ Integrations". */
export function ItemBack({ to, onBack }: { to: string; onBack: () => void }): ReactNode {
  return (
    <div className="pairz-item-back">
      <Button size="sm" variant="ghost" icon="chevron-left" onClick={onBack}>
        {say("backTo", { title: to })}
      </Button>
    </div>
  );
}

// Addresses this page load stepped to by opening an item: Back from one is the browser's.
const stepped = new Set<string>();
/**
 * This page's address (path and query), or nothing where there's none: a page
 * drawn on the server has no `location`, and shows no item and no panel.
 */
export function address(): string | undefined {
  return typeof location === "undefined" ? undefined : location.pathname + location.search;
}

/** The query of this page's address (empty where there's none). */
export const addressQuery = (): URLSearchParams =>
  new URLSearchParams(address()?.split("?")[1] ?? "");

// Where there's no address, an item's link is only its query: on this page, wherever it is.
const here = () => address() ?? "";

/** An address with these of its query changed (`undefined` removes one), the rest kept. */
export function withQuery(path: string, change: Record<string, string | undefined>): string {
  const [base, search = ""] = path.split("?");
  const query = new URLSearchParams(search);
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) query.delete(key);
    else query.set(key, value);
  }
  const text = query.toString();
  return text ? `${base}?${text}` : base!;
}

/**
 * Opens an address in this page: a history step, remembered as this load's
 * own, so Back from it is the browser's (see `backFrom`). `quiet`: only the
 * address changes, and whoever shows it hears `pairz:item` (the panel, beside
 * a page that stays as it is).
 */
export function step(path: string, quiet = false): void {
  stepped.add(path);
  if (!quiet) return go(path);
  history.pushState(history.state, "", path);
  dispatchEvent(new Event(ITEM_EVENT));
}

/**
 * Back from an item to `list` (its address without the item): the browser's
 * Back when this load stepped here; otherwise the address loses its item in
 * place, so Back never leaves the page (a reload, a copied link).
 */
export function backFrom(list: string, quiet = false): void {
  if (stepped.has(here())) {
    stepped.delete(here());
    history.back();
    return;
  }
  if (!quiet) return go(list, { replace: true });
  history.replaceState(history.state, "", list);
  dispatchEvent(new Event(ITEM_EVENT));
}

/** Heard when the panel's item changes without the page changing. */
export const ITEM_EVENT = "pairz:item";

/** What the address says the panel shows: its tab or section (`?panel=`) and item (`&item=`). */
export type PanelAsk = { part?: string; item?: string };

const panelAsk = (): PanelAsk => {
  const query = addressQuery();
  const part = query.get("panel") ?? undefined;
  const item = part ? query.get("item") ?? undefined : undefined;
  return { ...(part ? { part } : {}), ...(item ? { item } : {}) };
};

/** What the address asks of the panel, as it changes (Back, Forward, an item opened). */
export function usePanelAsk(): PanelAsk {
  const [ask, setAsk] = useState(panelAsk);
  useEffect(() => {
    const update = () =>
      setAsk((was) => {
        const next = panelAsk();
        return was.part === next.part && was.item === next.item ? was : next;
      });
    addEventListener("popstate", update);
    addEventListener(ITEM_EVENT, update);
    return () => {
      removeEventListener("popstate", update);
      removeEventListener(ITEM_EVENT, update);
    };
  }, []);
  return ask;
}

/** The panel's items for one part: in the address of the page it's beside. */
export function panelItems(part: string, item: string | undefined): Items {
  const href = (next: string) => withQuery(here(), { panel: part, item: next });
  return {
    ...(item ? { item } : {}),
    href,
    open: (next) => step(href(next), true),
    back: () => backFrom(withQuery(here(), { panel: undefined, item: undefined }), true),
  };
}

/** The page's items for one tab or section: in its own address (`?tab=…&item=…`). */
export function pageItems(path: string, item: string | undefined): Items {
  const href = (next: string) => withQuery(path, { item: next });
  return {
    ...(item ? { item } : {}),
    href,
    open: (next) => step(href(next)),
    back: () => backFrom(withQuery(path, { item: undefined })),
  };
}
