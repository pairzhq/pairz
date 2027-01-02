/**
 * Plugins on the org's page and a space's, as each person sees them: every install there is with
 * who sees it, one space's when it's picked; installing one says who it's for; and who sees it is
 * changed on its screen, by who manages all of its spaces.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { chatWeb } from "../../features/chat/web.ts";
import { spacesWeb } from "../../features/spaces/web.ts";
import { all, at, click, control, said, spoken } from "../../features/spaces/tests/page.tsx";
import { usage } from "../../features/usage/mod.ts";
import { webShell } from "../../features/web-shell/mod.ts";
import { pluginsWeb } from "../../packages/plugins/web.tsx";
import { test } from "../../testing/mod.ts";
import { features } from "./app.ts";
import {
  ana,
  bob,
  changed,
  done,
  everything,
  install,
  offering,
  reading,
  spaceOf,
  start,
  stores,
  withdrawn,
} from "./harness.ts";

const given = changed({}, { where: ["space", "org"], prices: [done] });

/** Ana runs the org, with Attic and Launch, and Reviews in Attic; Bob manages Shop. */
export async function opened() {
  const web = [webShell, chatWeb, spacesWeb, pluginsWeb];
  const rt = await start(stores.memory()(), [
    reading,
    usage,
    withdrawn,
    offering(given),
    ...web,
  ], features);
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob" });
  for (const [person, name] of [["ana", "Ana"], ["bob", "Bob"]]) {
    await rt.call("person.set", { person, name, email: `${person}@example.com` });
  }
  const launch = await spaceOf(rt, ana);
  const attic = await spaceOf(rt, ana, "Attic");
  const shop = await spaceOf(rt, bob, "Shop");
  await install(rt, attic);
  return { rt, launch, attic, shop };
}

const rows = () =>
  [...document.querySelectorAll(".plugins-row")].map((row) =>
    [".plugins-name", ".pairz-badge", ".seen-tag-who"].map((part) => {
      const found = row.querySelector(part);
      return found ? said(found) : "";
    }).join("|")
  );
const list = async (rt: Parameters<typeof everything>[0]) =>
  (await everything(rt, "pluginInstall")).map((one) => (one.in as string[]).join()).sort();

test("the org's page: each install with who sees it, a space's alone, and one installed for some", async () => {
  const { rt, launch, attic, shop } = await opened();
  try {
    await at(rt, "ana", "/org?tab=plugins", async () => {
      assertEquals(rows(), ["Reviews|Installed|Attic", "Reviews|Not installed|"]);
    });
    await at(rt, "ana", `/org?tab=plugins&space=${shop}`, () => {
      assertEquals(rows(), ["Reviews|Not installed|"]);
    });
    await at(rt, "ana", "/org?tab=plugins&item=reviews", async () => {
      await click("Install");
      assertStringIncludes(spoken(), "once for all the spaces that see it");
      // All spaces, to start from, but Attic, which has one of its own.
      await click("Attic", "dialog[open] input");
      await click("Install", "dialog[open] button");
      assertStringIncludes(spoken("dialog[open]"), "is installed in Attic already");
      await click("Attic", "dialog[open] input");
      await click("Install", "dialog[open] button");
      assertFalse(!!document.querySelector("dialog[open]"), spoken());
    });
    assertEquals(await list(rt), ["*,-,-" + attic, attic].sort());
    // Who sees it changes on its screen.
    await at(rt, "ana", "/org?tab=plugins&item=reviews", async () => {
      await click("Seen by All but Attic. Change it");
      await click("Only these spaces", "dialog[open] input");
      for (const space of ["Launch", "Shop"]) {
        if (!(control(space, "dialog[open] input") as HTMLInputElement).checked) {
          await click(space, "dialog[open] input");
        }
      }
      await click("Save", "dialog[open] button");
    });
    assertEquals(await list(rt), [[launch, shop].sort().join(), attic].sort());
  } finally {
    await rt.close();
  }
});

test("a space's page: what others have too is said, and not its manager's to change, but to take off", async () => {
  const { rt, launch, shop } = await opened();
  try {
    await install(rt, [launch, shop] as never);
    await at(rt, "bob", `/space/${shop}?tab=plugins`, () => {
      assertEquals(rows().map((row) => row.split("|").slice(0, 2)), [["Reviews", "Installed"]]);
      assert(all(".seen-tag-who").length === 1);
    });
    await at(rt, "bob", `/space/${shop}?tab=plugins&item=reviews`, () => {
      assertStringIncludes(spoken(), "Other spaces have it too.");
      assertEquals(control("Remove"), undefined);
    });
    await at(rt, "ana", `/space/${launch}?tab=plugins&item=reviews`, async () => {
      await click("Remove");
      assertStringIncludes(spoken("dialog[open]"), "Remove Reviews from every space that has it?");
    });
  } finally {
    await rt.close();
  }
});
