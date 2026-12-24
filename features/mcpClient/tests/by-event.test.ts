/**
 * Work an event started (a routine that runs when a card moves) uses no
 * person's own app: whoever moved the card would act with their sign-in. It
 * has what's shared with the space, and what nobody signs in to. Held where
 * tools are listed, where one is called, and where a routine is set up; for
 * an agent, for a tool with no agent, and through another routine. The
 * same person's own words, and a routine on time, use theirs as ever.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import { env, tempFile, test } from "../../../testing/mod.ts";
import { type RoutineRun, routines } from "../../routines/mod.ts";
import { ana, appWith, bob, closing, PLAIN } from "./fixtures/app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  ...(POSTGRES
    ? {
      postgres: () =>
        postgresStore({ url: POSTGRES, schema: `event_${crypto.randomUUID().slice(0, 8)}` }),
    }
    : {}),
};

const jobs = defineFeature({
  name: "jobs",
  collections: {
    job: {
      schema: {
        type: "object",
        properties: { in: { type: "string" } },
        additionalProperties: true,
      },
    },
  },
  actions: {
    "job.add": {
      input: { type: "object", additionalProperties: true },
      allow: () => true,
      run: (ctx, job: Record<string, unknown>) => ctx.db.collection("job").insertOne(job),
    },
  },
  resources: { shared: { job: {} }, routineEvents: { "job.created": { title: "A job is made" } } },
});

type Tool = { name: string };
const EVENT = { kind: "event", on: "job.created" };
const DAILY = { kind: "daily", time: "09:00", timezone: "UTC" };

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: work an event started uses what's shared, never a person's own app`, () =>
    closing(async () => {
      const app = await appWith(await make(), {
        more: [routines, jobs],
        // Every tool as itself, so one that isn't there is one it isn't offered.
        resources: { chat: { toolSearch: { above: 100 } } },
      });
      const { rt, launch } = app;
      const code = (promise: Promise<unknown>) =>
        promise.then(() => "done", (e) => (e as { code?: string }).code);
      // Hers alone; the space's integration, with her own sign-in; its one account; nobody's.
      await rt.call("mcp.connect", { name: "diary", url: PLAIN, token: "ana-diary" }, {
        actor: ana,
      });
      const { connection: mail } = await app.install("mail", { mode: "each" });
      const { server } = await app.install("desk", { mode: "space" });
      const { connection: desk } = await rt.call<{ connection: string }>("mcp.connect", {
        server,
        token: "the-desk",
      }, { actor: ana });
      await app.install("open");
      const all = await rt.call<Tool[]>("routine.tools", { in: launch }, { actor: ana });
      const some = await rt.call<Tool[]>("routine.tools", { in: launch, event: true }, {
        actor: ana,
      });
      const whoami = (tools: Tool[]) =>
        tools.map((t) => t.name).filter((name) => name.endsWith("whoami")).sort();
      assertEquals(whoami(all), ["desk_whoami", "diary_whoami", "mail_whoami", "open_whoami"]);
      assertEquals(whoami(some), ["desk_whoami", "open_whoami"]);

      // Set up on an event, one is refused, and so is one on time that turns to an event.
      const create = async (input: Record<string, unknown>, actor: Actor = ana) =>
        (await rt.call<{ routine: string }>("routine.create", { in: launch, ...input }, { actor }))
          .routine;
      const reads = { tool: { name: "mail_whoami" } };
      assertEquals(await code(create({ ...reads, schedule: EVENT })), "invalid");
      const timed = await create({ ...reads, schedule: DAILY });
      assertEquals(
        await code(rt.call("routine.update", { routine: timed, schedule: EVENT }, { actor: ana })),
        "invalid",
      );

      // Run by what happened, through another routine or by an agent, it isn't there.
      const chained = await create({ routine: timed, schedule: EVENT });
      const asks = await create({ text: "What's here?", agent: "north", schedule: EVENT });
      const stamps = await create({ tool: { name: "desk_whoami" }, schedule: EVENT });
      await rt.call("job.add", { _id: "j1", in: launch }, { actor: bob });
      await rt.idle();
      const runs = async (routine: string) =>
        await rt.query<RoutineRun[]>("routine.runs", { routine }, { actor: ana });
      const [run] = await runs(chained);
      assertEquals(run.outcome, "failed");
      assertStringIncludes(run.error!, "a person's own app");
      assertEquals((await runs(asks))[0].outcome, "sent");
      const its = (tools: string[]) => tools.filter((t) => t.endsWith("whoami"));
      assertEquals(its(app.sent.north.tools), ["desk_whoami", "open_whoami"]);
      assert(!app.sent.north.words.includes("mcp_servers_to_connect"));
      // The shared one is used, as itself.
      assertEquals((await runs(stamps)).map((r) => [r.outcome, r.output]), [
        ["done", "signed in with the-desk"],
      ]);
      assertEquals(app.plain.calls.map((c) => c.key), ["the-desk"]);

      // Called by its id, past any list, hers answers as if it weren't there.
      const use = (connection: string, actor: Actor) =>
        rt.call<string>("mcp.use", { connection, tool: "whoami" }, { actor });
      const led: Actor = { ...ana, in: launch, byEvent: true };
      const north: Actor = { kind: "agent", id: "north", for: led, in: launch };
      assertEquals([await code(use(mail!, led)), await code(use(mail!, north))], [
        "not_found",
        "not_found",
      ]);
      assertEquals(await use(desk, north), "signed in with the-desk");
      assertEquals(
        await use(mail!, { ...north, for: { ...ana, in: launch } }),
        "signed in with ana-mail",
      );

      // On time, and when she asks herself, it's hers as ever.
      await rt.call("routine.run", { routine: timed }, { actor: ana });
      await rt.idle();
      assertStringIncludes((await runs(timed))[0].output!, "signed in with ana-mail");
      await app.say("hello");
      assertEquals(its(app.sent.north.tools).length, 4);
    }));
}
