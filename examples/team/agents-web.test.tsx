/**
 * Agents on the web, as each kind of person has them: an agent's page says where it works and
 * changes it there; who runs the org takes one of the app's out of every space and has it back,
 * and adds agents to all of them from the org's Members; a space's manager brings one of the
 * app's into theirs, and reads the rest.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Runtime } from "../../runtime/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import models from "../../features/models/mod.ts";
import { chat } from "../../features/chat/mod.ts";
import { chatWeb } from "../../features/chat/web.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { spacesWeb } from "../../features/spaces/web.ts";
import { identity } from "../../features/identity/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { webShell } from "../../features/web-shell/mod.ts";
import { team } from "../../packages/team/features/team/mod.ts";
import { teamWeb } from "../../packages/team/features/team/web.ts";
import { all, at, click, control } from "../../features/spaces/tests/page.tsx";
import { test } from "../../testing/mod.ts";

const person = (id: string): Actor => ({ kind: "person", id });
const [ana, bob] = [person("ana"), person("bob")];

/** Ana runs the org; Bob manages Alpha and Beta, and wrote Maya for Alpha. North is everywhere, Scout nowhere. */
async function start() {
  const agent = (name: string, more = {}) => ({
    name,
    instructions: `I'm ${name}.`,
    model: "s/one",
    ...more,
  });
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      team,
      webShell,
      chatWeb,
      spacesWeb,
      teamWeb,
      defineFeature({
        name: "app",
        adapters: {
          llm: {
            s: {
              async *generate() {
                yield await Promise.resolve({ type: "text" as const, text: "ok" });
              },
            },
          },
        },
        resources: {
          shared: { thread: {}, message: {} },
          org: { id: "acme", name: "Acme", kind: "team" },
          provider: { s: { adapter: "s" } },
          agents: { north: agent("North", { default: true }), scout: agent("Scout") },
        },
      }),
    ],
  });
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob", role: "member" });
  const space = async (name: string) =>
    (await rt.call<{ space: string }>("space.create", { name }, { actor: bob })).space;
  const [alpha, beta] = [await space("Alpha"), await space("Beta")];
  await rt.call("agent.create", { name: "Maya", in: alpha, tools: [] }, { actor: bob });
  return { rt, alpha, beta };
}

const works = async (rt: Runtime, space: string) =>
  (await rt.call<{ agents: string[] }>("space.roster", { space })).agents;
const where = () => all(".seen-by, .seen-by-text").map((one) => one.replace("Seen by:", ""));

test("an agent's page says where it works, and who manages all of it changes that", async () => {
  const { rt, alpha, beta } = await start();
  try {
    await at(rt, "bob", "/agent/maya", async () => {
      assertEquals(where(), ["Alpha"]);
      await click("Seen by Alpha. Change it");
      await click("Beta", "input");
      await click("Save", ".seen-dialog button");
      assertEquals(where(), ["Alpha, Beta"]);
      assert(control("Edit"));
    });
    assertEquals(await works(rt, beta), ["north", "maya"]);
    // One of the app's isn't Bob's to change, but he has it in his own spaces.
    await at(rt, "bob", "/agent/scout", () => {
      assertEquals(where(), ["No space"]);
      assertFalse(!!control("Edit"));
      assert(control("Add to a space"));
    });
    await at(rt, "bob", `/space/${alpha}?tab=members`, async () => {
      await click("Add an agent");
      await click("Add Scout to Alpha");
      assertStringIncludes(document.body.textContent!, "Scout works in Alpha now.");
    });
    assertEquals(await works(rt, alpha), ["north", "scout", "maya"]);
  } finally {
    await rt.close();
  }
});

test("who runs the org takes one of the app's out of every space, and has it back", async () => {
  const { rt, alpha } = await start();
  try {
    await rt.call("agent.update", { agent: "north", description: "Runs our week." }, {
      actor: ana,
    });
    await at(rt, "ana", "/agent/north", async () => {
      assertEquals(where(), ["All spaces, guests too"]);
      assertStringIncludes(document.body.textContent!, "Changed for your org");
      await click("North: more");
      await click("Back to as the app has it");
      assertFalse(document.body.textContent!.includes("Changed for your org"));
      await click("North: more");
      await click("Take it out of every space…");
      await click("Take it out");
    });
    assertEquals(await works(rt, alpha), ["maya"]);
    await at(rt, "ana", "/org?tab=members", async () => {
      await click("Add an agent");
      await click("Add North to every space");
      assertStringIncludes(document.body.textContent!, "North works in every space now.");
    });
    assertEquals(await works(rt, alpha), ["north", "maya"]);
  } finally {
    await rt.close();
  }
});
