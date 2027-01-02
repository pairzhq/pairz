/**
 * Who sees an integration (its list, `in`), and whose agents then use it: one space, several, all,
 * guests only once it's marked, and a person's own in their Personal space, which goes with them.
 * And what rc.134 kept (a space, `*`, or `@`, one's own): the same tools, by the same names, on the
 * same sign-ins, for everyone as it was, and back.
 */
import { assertEquals } from "@std/assert";
import {
  type Actor,
  defineAction,
  defineFeature,
  type Doc,
  type Store,
  unshape,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { sourcedTools } from "../../chat/mod.ts";
import { join } from "../../spaces/tests/join.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import { mcpClient, type McpConnected, type McpIntegration } from "../mod.ts";
import { ana, appWith, bob, closing, person, PLAIN } from "./fixtures/app.ts";

const [cy, gus, zoe] = ["cy", "gus", "zoe"].map(person);
const any = { input: { type: "object" as const }, allow: () => true, record: false };
const probes = defineFeature({
  name: "probes",
  actions: {
    // The tools an agent's turn is offered, by the integrations' names for them.
    "probe.tools": defineAction({
      ...any,
      run: async (ctx) =>
        Object.keys(await sourcedTools(ctx, { agent: "north", thread: "t" }))
          .filter((name) => name.endsWith("_whoami")).map((name) => name.split("_")[0]),
    }),
    "probe.kept": defineAction({
      ...any,
      allow: undefined,
      run: (ctx, { of }: { of: string }) => ctx.db.collection(of).find({}, { sort: { _id: 1 } }),
    }),
  },
});
const code = (promise: Promise<unknown>) =>
  promise.then(() => "done", (error) => (error as { code: string }).code);
const north = (who: Actor, at: string, more = {}): Actor => ({
  kind: "agent",
  id: "north",
  for: who,
  in: at,
  ...more,
});

/**
 * Ana's org: Launch (bob an editor, cy its manager, gus a guest), Ops and Shop, and what's
 * installed: Launch's, Ops', the org's, one nobody signs in to, one account Launch lends, and
 * bob's own; bob and ana signed in.
 */
async function org(store: Store) {
  const app = await appWith(store, { more: [probes] });
  const { rt, launch } = app;
  const again = (await store.find("mcpServer", {})).length > 0;
  const call = <R>(actor: Actor, action: string, input: unknown = {}) =>
    rt.call<R>(action, input, { actor });
  const offered = (actor: Actor) =>
    call<string[]>(actor, "probe.tools").then((names) => names.sort());
  const use = (connection: string, actor: Actor) =>
    call<string>(actor, "mcp.use", { connection, tool: "whoami" });
  const list = async (actor: Actor, space: string) =>
    (await call<{ integrations: McpIntegration[] }>(actor, "mcp.here", { space })).integrations;
  const tools = { ...app, call, offered, use, list };
  if (again) {
    return { ...tools, ops: "ops", shop: "shop", ids: {} as Record<string, string>, old: "" };
  }
  for (const id of ["cy"]) await rt.call("org.join", { person: id });
  await rt.call("org.join", { person: "gus", role: "guest" });
  for (const [id, name] of [["ops", "Ops"], ["shop", "Shop"]]) {
    await call(ana, "space.create", { id, name });
  }
  await join(rt, launch, cy, "manager", ana);
  await join(rt, launch, gus, "editor", ana);
  await join(rt, "ops", bob, "editor", ana);
  await call(bob, "space.personal");
  const ids: Record<string, string> = {};
  const add = async (name: string, space: string, mode = "each") => {
    ids[name] = (await call<{ server: string }>(ana, "mcp.add", {
      url: PLAIN,
      name,
      space,
      tools: ["*"],
      mode,
    })).server;
  };
  await add("launches", launch);
  await add("opses", "ops");
  await add("orgs", "*");
  await add("open", "*", "none");
  await add("lent", launch, "space");
  const connect = async (actor: Actor, as: string, input: Record<string, unknown>) => {
    ids[as] = (await call<McpConnected>(actor, "mcp.connect", { token: `${as}-key`, ...input }))
      .connection;
  };
  await connect(bob, "bobs", { server: ids.launches });
  await connect(bob, "bobops", { server: ids.opses });
  await connect(bob, "boborg", { server: ids.orgs });
  await connect(cy, "cys", { server: ids.lent });
  await call(ana, "mcp.policy", { spaces: "allowed" });
  await connect(bob, "own", { url: PLAIN, name: "mine" });
  await add("before", launch);
  const old = ids.before;
  await connect(bob, "before", { server: old });
  return { ...tools, ops: "ops", shop: "shop", ids, old };
}

test("an integration of several spaces, or of all: who sees it, uses it, changes it, and lends it", () =>
  closing(async () => {
    const { launch, ops, shop, ids, old, call, offered, use, list } = await org(memoryStore());
    await call(ana, "mcp.remove", { server: old });
    const see = (name: string, list: string[], actor: Actor) =>
      call(actor, "seen.set", { on: "mcpServer", id: ids[name], in: list });
    assertEquals(await offered(north(bob, launch)), ["launches", "lent", "mine", "open", "orgs"]);
    assertEquals(await offered(north(bob, ops)), ["mine", "open", "opses", "orgs"]);
    assertEquals(await offered(north(gus, launch)), ["lent"]);

    // Who may not say who sees it: an editor, a manager of one of the spaces, a guest.
    assertEquals(await code(see("launches", [launch, ops], bob)), "forbidden");
    assertEquals(await code(see("launches", [launch, ops], cy)), "forbidden");
    assertEquals(await code(see("launches", ["*"], cy)), "forbidden");
    assertEquals(await code(see("orgs", [launch], gus)), "not_found");
    assertEquals(await code(see("launches", [launch], north(ana, launch))), "done");

    // Launch's for Ops too: bob's sign-in is his, and goes on in both.
    await see("launches", [launch, ops], ana);
    assertEquals(
      await offered(north(bob, ops)),
      ["launches", "mine", "open", "opses", "orgs"],
    );
    assertEquals((await use(ids.bobs, north(bob, ops))).endsWith("signed in with bobs-key"), true);
    assertEquals(await code(use(ids.bobs, north(bob, shop))), "not_found");
    assertEquals(await code(use(ids.bobs, north(ana, launch))), "not_found");
    // A name that's taken where others see it too isn't installed again in one of them.
    const again = { url: PLAIN, name: "launches", tools: ["*"] };
    assertEquals(await code(call(cy, "mcp.add", { ...again, space: launch })), "invalid");
    // It now takes managing both to change it.
    assertEquals(
      await code(call(cy, "mcp.edit", { server: ids.launches, url: `${PLAIN}?a` })),
      "forbidden",
    );
    assertEquals(await code(call(cy, "mcp.remove", { server: ids.launches })), "forbidden");

    // One account Launch lends: shown to Ops, Ops waits for a manager of its own to sign in.
    await see("lent", [launch, ops], ana);
    assertEquals((await offered(north(bob, launch))).includes("lent"), true);
    assertEquals((await offered(north(bob, ops))).includes("lent"), false);
    const lentTo = async (space: string) =>
      (await list(bob, space)).find((row) => row.name === "lent")!;
    assertEquals((await lentTo(launch)).as?.id, "cy");
    assertEquals([(await lentTo(ops)).state, (await lentTo(ops)).waitingOn], [
      "waiting",
      "manager",
    ]);
    await call(ana, "mcp.connect", { server: ids.lent, token: "anas-key" });
    assertEquals((await lentTo(ops)).as?.id, "ana");
    assertEquals((await offered(north(bob, ops))).includes("lent"), true);
    // All spaces don't share one.
    assertEquals(await code(see("lent", ["*"], ana)), "invalid");

    // Off a space's: its manager takes it off what others see too, and its agents stop using it.
    await see("launches", [ops], cy);
    assertEquals((await offered(north(bob, launch))).includes("launches"), false);
    await see("orgs", ["*", "-", "-shop"], ana);
    assertEquals(
      await offered(north(bob, ops)),
      ["launches", "lent", "mine", "open", "opses", "orgs"],
    );
    assertEquals((await list(ana, shop)).map((row) => row.name), ["open"]);

    // Guests too: gus signs in with his own account, and agents use it for him.
    assertEquals(await code(call(gus, "mcp.connect", { server: ids.orgs })), "not_found");
    await see("orgs", ["*", "*guests"], ana);
    await call(gus, "mcp.connect", { server: ids.orgs, token: "gus-key" });
    await see("open", ["*", "*guests"], ana);
    assertEquals(await offered(north(gus, launch)), ["lent", "open", "orgs"]);

    // The org's page: all its reader sees, but what's in Personal spaces; each place its own.
    const names = async (actor: Actor, space: string) =>
      (await list(actor, space)).map((row) => row.name).sort();
    assertEquals(await names(ana, "*"), ["launches", "lent", "open", "opses", "orgs"]);
    assertEquals(await names(bob, "*"), ["launches", "lent", "open", "opses", "orgs"]);
    assertEquals(await names(cy, "*"), ["lent", "open", "orgs"]);
    assertEquals(await names(bob, "personal:bob"), ["mine", "open", "orgs"]);
    assertEquals(await names(ana, "personal:bob"), ["open", "orgs"]);
    assertEquals(await code(list(zoe, launch)), "forbidden");
    assertEquals(await names(zoe, "*"), []);
    // Bob opens his own to Ops, which he doesn't manage: no; who manages Launch may, of theirs.
    await call(cy, "space.personal");
    await call(cy, "mcp.connect", { url: PLAIN, name: "cys-own", token: "cy-key" });
    const [own] = (await list(cy, "personal:cy")).filter((row) => row.name === "cys-own");
    assertEquals(
      await code(call(ana, "seen.set", { on: "mcpServer", id: own.server, in: [launch] })),
      "not_found",
    );
    await call(cy, "seen.set", { on: "mcpServer", id: own.server, in: [launch] });
    assertEquals((await lentTo(launch)).state, "ready");
    assertEquals((await names(bob, launch)).includes("cys-own"), true);
    assertEquals((await offered(north(bob, launch))).includes("cys-own"), false);
    assertEquals((await offered(north(cy, launch))).includes("cys-own"), true);
  }));

for (
  const [store, make] of Object.entries({
    memory: () => {
      const kept = memoryStore();
      return () => kept as Store;
    },
    sqlite: () => {
      const path = tempFile(".sqlite");
      return () => sqliteStore({ path }) as Promise<Store>;
    },
  })
) {
  test(`${store}: what rc.134 kept: the same tools on the same sign-ins, for everyone, and back`, () =>
    closing(async () => {
      const opened = make();
      const first = await org(await opened());
      const { launch, ids } = first;
      await first.rt.close();
      const kept = await opened();
      let { epoch } = await kept.open();
      // As rc.134 wrote them: where each was, a string; one's own, `@`.
      const old = (doc: Doc): Doc => {
        const [at] = doc.in as string[];
        return { ...doc, in: at.startsWith("personal:") ? "@" : at };
      };
      const was: Record<string, Doc[]> = {};
      await kept.transaction(epoch, async (tx) => {
        for (const each of ["mcpServer", "mcpConnection"]) {
          was[each] = (await kept.find(each, {}, { sort: { _id: 1 } })).map(old);
          await tx.rewrite(each, was[each]);
        }
        // Before the catalog: bob's sign-in in Launch, with no entry.
        const { server: _, ...before } = was.mcpConnection.find(({ _id }) => _id === ids.before)!;
        was.mcpConnection = was.mcpConnection.map((doc) => doc._id === ids.before ? before : doc);
        await tx.rewrite("mcpConnection", [before]);
        await tx.delete("mcpServer", { _id: first.old });
        was.mcpServer = was.mcpServer.filter(({ _id }) => _id !== first.old);
        // Cy never opened a Personal space, and has one of their own; zoe left the org.
        const mine = was.mcpServer.find(({ name }) => name === "mine")!;
        await tx.insert("mcpServer", [
          { ...mine, _id: "cys-own", by: "cy" },
          { ...mine, _id: "zoes-own", by: "zoe" },
        ]);
        await tx.delete("sys.upgrades", {
          _id: { $in: ["mcpServer.seen", "mcpConnection.seen", "mcp.upgradePersonal"] },
        }, { many: true });
      });
      await kept.close();

      const { rt, offered, use, list, call } = await org(await opened());
      const find = async (of: string) => await rt.call<Doc[]>("probe.kept", { of });
      assertEquals(
        (await find("mcpServer")).map(({ name, by, in: list }) => `${name} ${by} ${list}`).sort(),
        [
          "launches ana launch",
          "lent ana launch",
          "mine bob personal:bob",
          "mine cy personal:cy",
          "mine zoe personal:zoe",
          "open ana *",
          "opses ana ops",
          "orgs ana *",
        ],
      );
      assertEquals(
        (await find("space")).map(({ _id }) => _id).filter((id) => id.startsWith("personal:")),
        ["personal:ana", "personal:bob", "personal:cy"],
      );
      // The tools, whoever asks, where: as rc.134 offered them, in its order.
      const personal = "personal:bob";
      for (
        const [actor, names] of [
          [north(bob, launch), ["before", "launches", "mine", "lent", "orgs", "open"]],
          [north(bob, "ops"), ["opses", "mine", "orgs", "open"]],
          [north(bob, personal), ["mine", "orgs", "open"]],
          [north(ana, launch), ["lent", "open"]],
          [north(ana, "shop"), ["open"]],
          [north(cy, launch), ["lent", "open"]],
          [north(gus, launch), ["lent"]],
          [north({ kind: "contact", id: "c" }, launch), []],
          // One from outside has those it lists, by their ids as they were.
          [north(bob, launch, { outside: { integrations: [ids.launches, ids.orgs] } }), [
            "launches",
            "orgs",
          ]],
          [north(bob, launch, { outside: { integrations: [] } }), []],
        ] as [Actor, string[]][]
      ) {
        const now = await offered(actor);
        assertEquals([...now].sort(), [...names].sort(), JSON.stringify(actor));
      }
      // On the same sign-ins: each token opens still.
      const says = async (id: string, actor: Actor) => (await use(id, actor)).split("with ")[1];
      assertEquals(await says(ids.bobs, north(bob, launch)), "bobs-key");
      assertEquals(await says(ids.before, north(bob, launch)), "before-key");
      assertEquals(await says(ids.own, north(bob, "ops")), "own-key");
      assertEquals(await says(ids.cys, north(gus, launch)), "cys-key");
      assertEquals(await code(use(ids.own, north(ana, "ops"))), "not_found");
      // Nobody else sees what's their own, the org's owner neither.
      assertEquals((await list(ana, "*")).map((row) => row.name).sort(), [
        "launches",
        "lent",
        "open",
        "opses",
        "orgs",
      ]);
      assertEquals(
        (await call<{ name: string }[]>(ana, "mcp.servers")).some((s) => s.name === "mine"),
        false,
      );
      await rt.close();

      const back = await opened();
      ({ epoch } = await back.open());
      await unshape(back, epoch, mcpClient.reshapes!);
      for (const each of ["mcpServer", "mcpConnection"]) {
        const now = (await back.find(each, {}, { sort: { _id: 1 } }))
          .filter(({ _id }) => was[each].some((doc) => doc._id === _id));
        assertEquals(
          now.map(({ _id, in: at }) => [_id, at]),
          was[each].map(({ _id, in: at }) => [_id, at]),
        );
      }
      await back.close();
    }));
}
