/**
 * The person's Settings (Compass M1.4): where front ends mark their menu entries as tabs, the
 * menu says Settings in their place (and in place of their name, which moves to Profile), and
 * keeps the rest; `/settings` opens Profile, `/settings/<key>` that entry's page, as a panel.
 * Without tabs, the menu is as it was.
 */
import { assertEquals, assertStringIncludes } from "@std/assert";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import { tabView, userMenuOf } from "../lib/menu.ts";
import { Me } from "../lib/web/me.tsx";
import { settingsView } from "../lib/web/settings.tsx";

const noCall = () => Promise.resolve({} as never);
const plain = (markup: string) => markup.replace(/<style[\s\S]*?<\/style>/g, "");
const items = (markup: string) =>
  [...markup.matchAll(/role="separator"|pairz-menu-label">([^<]*)</g)]
    .map(([, label]) => label ?? "—");

const given = {
  welcome: { label: "How Compass works", icon: "info", href: "/?welcome=1", order: 5 },
  accounts: { label: "Your AI", icon: "sparkles", href: "/accounts", order: 10, tab: true },
  notifications: {
    label: "Notifications",
    icon: "bell",
    href: "/notifications",
    order: 20,
    tab: true,
  },
  computers: {
    label: "Computers",
    icon: "computer",
    href: "/computers",
    order: 30,
    tab: true,
    was: "toolbox",
  },
};

test("with tabs, the menu says Settings first, keeps the rest, and signs out", () => {
  const menu = [...userMenuOf(given), { label: "Org settings", href: "/org" }];
  const markup = plain(renderToStaticMarkup(<Me name="Ana" menu={menu as never} call={noCall} />));
  assertEquals(items(markup), ["Settings", "How Compass works", "Org settings", "—", "Sign out"]);
  assertStringIncludes(markup, 'href="/settings"');
  // Without tabs: as it was, their name first.
  const before = plain(renderToStaticMarkup(
    <Me name="Ana" menu={[{ label: "Your AI", href: "/accounts" }]} call={noCall} />,
  ));
  assertEquals(items(before), ["Your name", "Your AI", "—", "Sign out"]);
});

test("a tab draws the page its address names", () => {
  assertEquals(
    userMenuOf(given).map(tabView),
    ["", "accounts", "notifications", "computers"],
  );
  assertEquals(tabView({ label: "x", href: "/a%20b/c?d=1" }), "a b");
});

/** Settings as the shell shows it at `/settings/<id>`: what it drew for a tab, and the page. */
const settings = (id?: string, resources: Record<string, unknown> = {}) => {
  const drawn: unknown[] = [];
  const ctx = {
    hints: { in: "s1" },
    resources: { userMenu: given, ...resources },
    viewer: { name: "p1", label: "Ana Lima", email: "ana@example.com" },
    call: noCall,
    show: (view: string, _doc: unknown, hints: unknown) => {
      drawn.push([view, hints]);
      return <p>{`page ${view}`}</p>;
    },
    db: {},
  };
  const markup = plain(
    renderToStaticMarkup(<>{settingsView(id ? { _id: id } : {}, ctx as never)}</>),
  );
  return { markup, drawn };
};

test("/settings opens General: how they show, and their name to change", () => {
  const { markup, drawn } = settings();
  for (const tab of ["General", "Your AI", "Notifications", "Computers"]) {
    assertStringIncludes(markup, tab);
  }
  assertStringIncludes(markup, "Ana Lima");
  assertStringIncludes(markup, "Change your name");
  assertStringIncludes(markup, 'href="/settings/notifications"');
  assertEquals(drawn, []);
});

test("General offers the page's languages in a select, where it comes in two or more", () => {
  const en = { label: "English", href: "/?lang=en" };
  const pt = { label: "Português", href: "/?lang=pt", current: true };
  const { markup } = settings(undefined, { languages: { en, pt } });
  const select = markup.match(/<select aria-label="Language">.*?<\/select>/)?.[0] ?? "";
  assertEquals(
    [...select.matchAll(/<option value="(\w+)"([^>]*)>([^<]*)</g)].map((m) => m.slice(1)),
    [
      ["en", ' lang="en"', "English"],
      ["pt", ' lang="pt" selected=""', "Português"],
    ],
  );
  assertEquals(settings(undefined, { languages: { en } }).markup.includes("<select"), false);
});

test("/settings/<key> draws that page, as a panel, in the same place; an unknown one, General", () => {
  const { markup, drawn } = settings("notifications");
  assertEquals(drawn, [["notifications", { in: "s1", mode: "panel" }]]);
  assertStringIncludes(markup, "page notifications");
  // The key of a tab that's gone: the one that took it over.
  assertEquals(settings("toolbox").drawn, [["computers", { in: "s1", mode: "panel" }]]);
  // A key not marked a tab (or none at all): General.
  assertEquals(settings("welcome").drawn, []);
  assertEquals(settings("nope").drawn, []);
});
