/**
 * Spaces on the web, their logic: a space's tabs as front ends add them (in
 * order, the one the address asks for, each one's address), the kinds of
 * member its invite surface adds, spaces in the sidebar's order and those
 * archived apart, where something may move to, who a member is, members in
 * a list's order and by kind, who can't be taken out, the roles agents
 * work in, and inviting in words that never say who has an account.
 */
import { assertEquals } from "@std/assert";
import type { Member } from "../contract.ts";
import {
  chosen,
  givenTab,
  isFor,
  kindsOf,
  newPath,
  partNamed,
  sectionOf,
  startsOf,
  tabsOf,
} from "../lib/web/tabs.ts";
import { placePath, type Reached } from "../contract.ts";
import {
  addressesOf,
  AGENT_ROLES,
  apart,
  aRole,
  byKind,
  byMember,
  bySpace,
  destinations,
  EMAIL,
  invitedNote,
  lastManager,
  listed,
  peopleIn,
  roleName,
  spaceName,
  whoOf,
} from "../lib/web/who.ts";
import { test } from "../../../testing/mod.ts";

test("a space's tabs: in their order, without those taken away, the one asked for or the first", () => {
  const tabs = tabsOf({
    settings: { title: "Settings", view: "space.settings", order: 90 },
    chats: { title: "Chats", view: "chats", order: 10 },
    notes: { title: "Notes", view: "notes", order: 50 },
    memories: null,
    broken: { title: "No view" },
    alpha: { title: "Alpha", view: "alpha", order: 50 },
  }, "s1");
  assertEquals(tabs.map((t) => t.key), ["chats", "alpha", "notes", "settings"]);
  assertEquals(chosen(tabs, "notes")?.key, "notes");
  assertEquals(chosen(tabs, "gone")?.key, "chats");
  assertEquals(chosen(tabs, undefined)?.key, "chats");
  assertEquals(chosen([], "chats"), undefined);
  assertEquals(tabsOf(undefined, "s1"), []);
  assertEquals(placePath("a b"), "/space/a%20b");
  assertEquals(placePath("s1", "computer"), "/space/s1?tab=computer");
});

test("a space just made asks what it starts with, only when there's something to", () => {
  const starts = { late: { view: "b", order: 2 }, gone: null, plugins: { view: "a" } };
  assertEquals(startsOf(starts).map((one) => one.view), ["a", "b"]);
  assertEquals(newPath("a b", starts), "/space/a%20b?new=1");
  assertEquals([newPath("s1", undefined), newPath("s1", { gone: null })], [
    "/space/s1",
    "/space/s1",
  ]);
});

test("a tab's sections: under it, in their order; a section's key opens its tab there", () => {
  const tabs = tabsOf({
    settings: {
      title: "Settings",
      view: "space.settings",
      order: 90,
      own: "General",
      menu: "side",
    },
    chats: { title: "Chats", view: "chats", order: 10 },
    memories: { title: "Memories", view: "memories", under: "settings", order: 20 },
    members: { title: "Members", view: "space.members", under: "settings", order: 10 },
    whatsapp: {
      title: "WhatsApp",
      view: "whatsapp",
      under: "settings",
      group: "Channels",
      order: 40,
    },
    // Its tab isn't there: a tab of its own.
    orphan: { title: "Orphan", view: "orphan", under: "gone", order: 50 },
    taken: null,
  }, "s1");
  assertEquals(tabs.map((t) => t.key), ["chats", "orphan", "settings"]);
  assertEquals(tabs[2].sections.map((s) => s.key), ["members", "memories", "whatsapp"]);
  assertEquals(tabs[0].sections, []);
  const settings = chosen(tabs, "memories");
  assertEquals(settings?.key, "settings");
  assertEquals(sectionOf(settings, "memories")?.key, "memories");
  // The tab itself: its own View.
  assertEquals(sectionOf(chosen(tabs, "settings"), "settings"), undefined);
  assertEquals(sectionOf(chosen(tabs, "gone"), "gone"), undefined);
  assertEquals(placePath("s1", "settings", true), "/space/s1?tab=settings&open=1");
  assertEquals(placePath("s1", "memories"), "/space/s1?tab=memories");
});

test("who can be added: People first, then the kinds front ends add; Personal takes agents only", () => {
  const given = {
    bots: { title: "Bots", view: "bot.add", order: 30 },
    agents: { title: "Agents", view: "agent.add", order: 20, personal: true },
    gone: null,
    broken: { title: "No view" },
  };
  assertEquals(kindsOf(given, false), [
    { key: "people", title: "People" },
    { key: "agents", title: "Agents", view: "agent.add" },
    { key: "bots", title: "Bots", view: "bot.add" },
  ]);
  assertEquals(kindsOf(given, true), [{ key: "agents", title: "Agents", view: "agent.add" }]);
  assertEquals(kindsOf(undefined, false), [{ key: "people", title: "People" }]);
  assertEquals(kindsOf(undefined, true), []);
});

test("spaces as the sidebar lists them: Personal first, then by name", () => {
  const spaces = [
    { name: "launch", kind: "shared" },
    { name: "Personal", kind: "personal" },
    { name: "Design", kind: "shared" },
  ];
  assertEquals(bySpace(spaces).map((s) => s.name), ["Personal", "Design", "launch"]);
  assertEquals(spaceName({ name: "personal:ana", kind: "personal" }), "Personal");
  assertEquals(spaceName({ name: "Launch", kind: "shared" }), "Launch");
});

test("who a member is, members in a list's order, and the last manager", () => {
  assertEquals(whoOf("person:ana"), { kind: "person", id: "ana", name: "ana" });
  assertEquals(whoOf("agent:maya"), { kind: "agent", id: "maya", name: "maya" });
  assertEquals(whoOf("space:launch:eu"), { kind: "space", id: "launch:eu", name: "launch:eu" });
  assertEquals(whoOf("bob"), { kind: "person", id: "bob", name: "bob" });
  // A person by their name; a sign-in's id never shows as one.
  const names = { "google:1139": "Ana Lima" };
  assertEquals(whoOf("person:google:1139", names), {
    kind: "person",
    id: "google:1139",
    name: "Ana Lima",
  });
  assertEquals(whoOf("person:google:2240").name, "someone");
  assertEquals(
    spaceName({ name: "personal:x", kind: "personal", owner: "google:1139" }, "me", names),
    "Ana Lima's Personal",
  );
  const m = (member: string, role = "editor"): Member => ({
    _id: `s|${member}`,
    space: "s",
    member,
    role,
  });
  const members = [
    m("agent:north"),
    m("person:zoe"),
    m("space:sales", "viewer"),
    m("agent:maya"),
    m("person:ana", "manager"),
    m("person:bob"),
  ];
  assertEquals(byMember(members, "bob").map((x) => x.member), [
    "person:bob",
    "person:ana",
    "person:zoe",
    "agent:maya",
    "agent:north",
    "space:sales",
  ]);
  assertEquals(peopleIn(members).map((x) => x.member), ["person:zoe", "person:ana", "person:bob"]);
  assertEquals(lastManager(members, "person:ana"), true);
  assertEquals(lastManager(members, "person:bob"), false);
  assertEquals(lastManager([...members, m("person:zoe2", "manager")], "person:ana"), false);
  assertEquals([roleName("viewer"), roleName("manager"), roleName("commenter")], [
    "Viewer",
    "Manager",
    "Commenter",
  ]);
  // Agents work as editors (answering chats) or viewers (reading only), never managers.
  assertEquals(AGENT_ROLES.map((r) => r.value), ["editor", "viewer"]);
});

test("archived spaces apart, and where something may move: spaces in use you may write in", () => {
  const space = (name: string, can: Reached["can"], more: Partial<Reached> = {}): Reached => ({
    _id: name.toLowerCase(),
    name,
    kind: "shared",
    can,
    ...more,
  });
  const spaces = [
    space("Launch", ["read", "write", "manage"]),
    space("Old", ["read", "write"], { archived: "2026-10-01T00:00:00Z" }),
    space("personal:ana", ["read", "write", "manage"], { kind: "personal" }),
    space("Board", ["read"]),
    space("Design", ["read", "write"]),
  ];
  const { active, archived } = apart(spaces);
  assertEquals(active.map((s) => s.name), ["personal:ana", "Board", "Design", "Launch"]);
  assertEquals(archived.map((s) => s.name), ["Old"]);
  assertEquals(destinations(spaces, "launch").map((s) => s._id), ["personal:ana", "design"]);
  assertEquals(destinations(spaces).map((s) => s._id), ["personal:ana", "design", "launch"]);
});

test("members by kind: people, agents, and spaces drawing on it", () => {
  const m = (member: string): Member => ({
    _id: `s|${member}`,
    space: "s",
    member,
    role: "editor",
  });
  const kinds = byKind([m("person:ana"), m("agent:maya"), m("space:sales"), m("agent:north")]);
  assertEquals(kinds.people.map((x) => x.member), ["person:ana"]);
  assertEquals(kinds.agents.map((x) => x.member), ["agent:maya", "agent:north"]);
  assertEquals(kinds.spaces.map((x) => x.member), ["space:sales"]);
});

test("inviting in words: roles with their article, several addresses, and never who has an account", () => {
  assertEquals([aRole("editor"), aRole("viewer"), aRole("manager"), aRole("owner")], [
    "an editor",
    "a viewer",
    "a manager",
    "an owner",
  ]);
  assertEquals(addressesOf(" bob@example.com, cy@example.com;dee@example.com  "), [
    "bob@example.com",
    "cy@example.com",
    "dee@example.com",
  ]);
  assertEquals(addressesOf("  "), []);
  assertEquals(["bob@example.com", "bob@example", "bob", "a@b.c"].map((e) => EMAIL.test(e)), [
    true,
    false,
    false,
    true,
  ]);
  assertEquals([listed(["a"]), listed(["a", "b"]), listed(["a", "b", "c"])], [
    "a",
    "a and b",
    "a, b and c",
  ]);
  assertEquals(invitedNote(["x@y.com"]), "Invited x@y.com. They'll join once they accept.");
  assertEquals(
    invitedNote(["x@y.com", "z@y.com"]),
    "Invited x@y.com and z@y.com. Each joins once they accept.",
  );
});

test("Plugins, Computers and Apps: what agents know, where they work, what they shipped", async () => {
  // Only these features' tabs: in a real space Board, Documents, Files, Routines and Memories
  // are in the top row too.
  const given = Object.assign(
    {},
    (await import("../resources/web/tabs.ts")).default,
    (await import("../../computers/resources/web/tabs.ts")).default,
    (await import("../../mcpClient/resources/web/tabs.ts")).default,
    (await import("../../skills/resources/web/tabs.ts")).default,
  );
  // As @pairz/plugins puts it there.
  const plugins = { title: "Plugins", view: "plugins.place", order: 60 };
  const tabs = tabsOf({ ...given, plugins }, "s1");
  assertEquals(tabs.map((t) => [t.key, t.sections.map((s) => s.key)]), [
    ["plugins", ["skills", "tools"]],
    ["computer", ["env"]],
    ["apps", []],
    ["members", []],
    ["settings", ["general"]],
  ]);
  // The addresses there were go on opening the same screen: a section, by its key; and Toolbox,
  // that's gone, what it opened first.
  const at = (asked: string) => {
    const tab = chosen(tabs, asked);
    return [tab?.key, (sectionOf(tab, asked) ?? tab)?.view];
  };
  assertEquals(["plugins", "skills", "tools", "computer", "env", "apps", "toolbox"].map(at), [
    ["plugins", "plugins.place"],
    ["plugins", "skills"],
    ["plugins", "mcp.place"],
    ["computer", "computer.space"],
    ["computer", "env.space"],
    ["apps", "computer.apps"],
    ["computer", "computer.space"],
  ]);
  // In an app without plugins, skills and integrations are tabs of their own, in the same place.
  assertEquals(tabsOf(given, "s1").map((t) => t.key), [
    "skills",
    "tools",
    "computer",
    "apps",
    "members",
    "settings",
  ]);
});

test("the org's tabs: its own and those of both, for whom they are; staff see them all", () => {
  const given = {
    settings: { title: "Settings", order: 90, menu: "side" },
    about: { title: "About", view: "org.about", under: "settings", order: 10, for: "org" },
    general: { title: "General", view: "space.settings", under: "settings", for: "space" },
    billing: {
      title: "Billing",
      view: "billing.org",
      under: "settings",
      order: 40,
      for: "org",
      roles: ["owner"],
    },
    members: { title: "Members", view: "members", order: 20, roles: ["owner", "member"] },
    partner: {
      title: "Partner",
      view: "partner.org",
      under: "settings",
      order: 50,
      for: "org",
      roles: ["owner"],
      when: "partner.is",
    },
  };
  const keys = (role: string | null, staff = false, has?: Record<string, boolean>) =>
    tabsOf(given, "*", { standing: { role, staff }, ...(has ? { has } : {}) })
      .flatMap((t) => [t.key, ...t.sections.map((s) => `${t.key}/${s.key}`)]);
  assertEquals(keys("owner"), ["members", "settings", "settings/about", "settings/billing"]);
  assertEquals(keys("member"), ["members", "settings", "settings/about"]);
  assertEquals(keys(null), ["settings", "settings/about"]);
  assertEquals(keys(null, true), keys("owner"));
  // One only some orgs have: once this one says it does, staff too, and still for whom it is.
  assertEquals(keys(null, true, { "partner.is": false }), keys("owner"));
  assertEquals(keys("owner", false, { "partner.is": true }).at(-1), "settings/partner");
  assertEquals(keys("member", false, { "partner.is": true }), keys("member"));
  // A space's page has those of both and its own, whatever the person's role in the org.
  const space = tabsOf(given, "s1");
  assertEquals(space.map((t) => [t.key, t.sections.map((s) => s.key)]), [
    ["members", []],
    ["settings", ["general"]],
  ]);
  assertEquals(
    [isFor({}, "*"), isFor({ for: "space" }, "*"), isFor({ for: "org" }, "s1")],
    [true, false, false],
  );
  // What an address names there, whoever it's for: what isn't theirs can be said.
  assertEquals(givenTab(given, "*", "billing")?.title, "Billing");
  assertEquals([givenTab(given, "*", "general"), givenTab(given, "*", "gone")], [
    undefined,
    undefined,
  ]);
  assertEquals([placePath("*"), placePath("*", "billing")], ["/org", "/org?tab=billing"]);
});

test("a tab with sections alone opens its first, and says whether the address chose it", () => {
  const tabs = tabsOf({
    settings: { title: "Settings", order: 90 },
    general: { title: "General", view: "g", under: "settings", order: 1 },
    api: { title: "API", view: "a", under: "settings", order: 2, was: ["keys", "tokens"] },
  }, "s1");
  const settings = chosen(tabs, "settings");
  assertEquals(sectionOf(settings, "settings")?.key, "general");
  // A phone shows the menu until one is chosen.
  assertEquals(partNamed(settings, "settings"), undefined);
  // It took over from several: each of their addresses opens it.
  for (const asked of ["api", "keys", "tokens"]) {
    assertEquals([chosen(tabs, asked)?.key, partNamed(settings, asked)?.key], ["settings", "api"]);
  }
  assertEquals(partNamed(settings, undefined), undefined);
});
