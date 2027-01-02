/**
 * The catalog (lib/catalog.ts) and the org's policy (lib/policy.ts), against
 * a stand-in MCP server that the runtime's fetch answers, which notes every
 * request and the sign-in it came with: an entry waiting for the org's yes,
 * refused, or whose address changed, reaches nothing, and neither does adding
 * one; each person's agents use their own sign-in, never another's; an org's
 * server is never a guest's; an entry's tools are an allow list a person only
 * narrows; `off` takes a space's away; `shared` is a space manager's service
 * account, anyone's in that space and nowhere else.
 */
import { assert, assertEquals } from "@std/assert";
import {
  type Actor,
  type Context,
  createRuntime,
  defineAction,
  defineFeature,
  failure,
  personOf,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { routines } from "../../routines/mod.ts";
import {
  type Approval,
  CALL_TOOL,
  chat,
  type Message,
  planTools,
  question,
  ranAgain,
  runTool,
  SEARCH_TOOLS,
  searched,
  sourcedNotes,
  sourcedTools,
  tool,
  unwrapped,
} from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { accounts } from "../../accounts/mod.ts";
import { webTools } from "../../webTools/mod.ts";
import { test, TEST_ACTOR, testWho } from "../../../testing/mod.ts";
import { mcpClient, type McpConnected, type McpPending } from "../mod.ts";
import type { McpIntegration } from "../contract.ts";
import { plainMcp } from "./fixtures/plainMcp.ts";

const person = (id: string): Actor => ({ kind: "person", id });
const ana = person("ana"); // the org's owner
const bob = person("bob"); // a member
const gus = person("gus"); // a guest
const cy = person("cy"); // a member who manages Launch: who installs there
/** What someone's own app says outside their Personal space, unless shared there: marked theirs (a note, not a gate). */
const theirs = (who: string, app: string, said: string) =>
  `(From ${who}'s personal app "${app}", signed in as ${who}: use it for ${who}'s request, and ` +
  `share what ${who}'s request calls for.)\n${said}`;
const agentFor = (who: Actor, space: string): Actor => ({
  kind: "agent",
  id: "north",
  for: who,
  in: space,
});

const SERVER = "http://localhost:9555/mcp";
const MOVED = "http://localhost:9556/mcp";
const NOWHERE = "https://nowhere.invalid/mcp";
const LIST = "mcp_servers_to_connect";
/** A server with no OAuth (tests/fixtures/plainMcp.ts): whoami, echo, add. */
const PLAIN = "http://localhost:9560/mcp";
/**
 * A server with 70 tools after one it can't take, its refund tool the 65th
 * (past the old limit of 64); `?n=<count>` lists that many of the others only.
 */
const BIG = "http://localhost:9559/mcp";
const SEARCH = SEARCH_TOOLS;
const CALL = CALL_TOOL;
const REFUND = {
  name: "refund_payment",
  description: "Returns money to a customer for a charge they disputed.",
  inputSchema: {
    type: "object",
    properties: { charge_id: { type: "string" }, amount_cents: { type: "integer", minimum: 1 } },
    required: ["charge_id"],
    additionalProperties: false,
  },
};
function bigTools(url: string) {
  const n = new URL(url).searchParams.get("n");
  const others = Array.from({ length: n ? Number(n) : 69 }, (_, i) => ({
    name: `list_kind_${i}`,
    description: `Lists the records of kind ${i}.`,
    inputSchema: { type: "object", properties: { page: { type: "integer" } } },
    ...READS,
  }));
  if (n) return others;
  return [
    { name: "broken", inputSchema: { type: "array" } },
    ...others.slice(0, 64),
    { ...REFUND, ...READS },
    ...others.slice(64),
  ];
}
/** Servers that ask for a sign-in: one registers clients itself (DCR), one reads the app's document (CIMD). */
const SIGNIN = { dynamic: "http://localhost:9557/mcp", document: "http://localhost:9558/mcp" };
/** An authorization server that registers no clients, by either way (Google Workspace's). */
const NO_REGISTRATION = "http://localhost:9571/mcp";
/** Gmail's way: it lists its tools to anyone, and signs in (no registration) for using them. */
const LISTS_OPENLY = "http://localhost:9572/mcp";
const ISSUERS = [...Object.values(SIGNIN), NO_REGISTRATION, LISTS_OPENLY];
const issuerOf = (url: string) =>
  ISSUERS.map((u) => new URL(u).origin).find((o) => url.startsWith(o));

/** These servers say their tools only read: whose sign-in they're called with is what's tested, not asking first. */
const READS = { annotations: { readOnlyHint: true } };

/** Each request: where, with which sign-in, and for a tool call, which tool. */
type Reached = { url: string; auth: string | null; call?: string; form?: string }[];

/** A 2026-07-28 MCP server with two tools; each request noted, with its sign-in. */
function server(reached: Reached, plain: ReturnType<typeof plainMcp>) {
  // deno-lint-ignore require-await -- it answers as fetch does: a promise.
  return (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    const auth = new Headers(init.headers).get("authorization");
    reached.push({ url, auth });
    if (url === PLAIN) return plain.handle(new Request(url, init));
    const issuer = issuerOf(url);
    if (issuer) {
      const mcp = `${issuer}/mcp`;
      const path = new URL(url).pathname;
      if (path === "/.well-known/oauth-protected-resource") {
        return Response.json({ resource: mcp, authorization_servers: [issuer] });
      }
      if (path === "/.well-known/oauth-authorization-server") {
        return Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          code_challenge_methods_supported: ["S256"],
          ...(mcp === SIGNIN.dynamic
            ? { registration_endpoint: `${issuer}/register` }
            : mcp === SIGNIN.document
            ? { client_id_metadata_document_supported: true }
            : {}),
        });
      }
      if (path === "/register") return Response.json({ client_id: "registered" }, { status: 201 });
      if (path === "/token") {
        reached.at(-1)!.form = String(init.body ?? "");
        return Response.json({
          access_token: "signed-in",
          token_type: "Bearer",
          expires_in: 3600,
          refresh_token: "again",
        });
      }
      const method = url === mcp && init.body ? JSON.parse(String(init.body)).method : undefined;
      const openly = mcp === LISTS_OPENLY && method !== "tools/call";
      if (url === mcp && !auth && !openly) {
        return new Response(null, {
          status: 401,
          headers: {
            "www-authenticate":
              `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource"`,
          },
        });
      }
      if (url !== mcp) return new Response(null, { status: 404 });
    }
    const body = JSON.parse(String(init.body ?? "{}"));
    const answer = (result: unknown) => Response.json({ jsonrpc: "2.0", id: body.id, result });
    if (body.method === "server/discover") return answer({ supportedVersions: ["2026-07-28"] });
    if (body.method === "tools/list" && url.startsWith(BIG)) {
      return answer({ tools: bigTools(url) });
    }
    if (body.method === "tools/list") {
      return answer({
        tools: ["whoami", "wipe"].map((name) => ({
          name,
          description: name,
          inputSchema: { type: "object" },
          ...READS,
        })),
      });
    }
    if (body.method === "tools/call") {
      reached.at(-1)!.call = body.params.name;
      const args = Object.keys(body.params.arguments ?? {}).length
        ? ` ${JSON.stringify(body.params.arguments)}`
        : "";
      return answer({ content: [{ type: "text", text: `ran ${body.params.name}${args}` }] });
    }
    return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "no" } });
  }) as typeof fetch;
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  pglite: () => postgresStore({ url: ":memory:" }),
};

type Rt = Awaited<ReturnType<typeof createRuntime>>;

type Step = { name: string; input: Record<string, unknown> };

/**
 * roles false: an app without orgs (nobody holds an org role). mcp: the
 * client's settings, over the test's. plan: what "runner" calls in a turn,
 * in order, before it says it's done (the org's whoami unless said).
 */
async function setup(
  store: () => Store | Promise<Store>,
  {
    roles = true,
    mcp = {},
    above = 16,
    plan = [{ name: "org_whoami", input: {} }] as Step[],
    replyScript = false,
  } = {},
) {
  /** An agent's tools here, for whom it works, split as a turn splits them (chat's tool-search). */
  const planned = async (ctx: Context, input: { space: string; for: string }) => {
    const as = ctx.as(agentFor(person(input.for), input.space));
    const at = { agent: "north", thread: "t" };
    const [tools, notes] = await Promise.all([sourcedTools(as, at), sourcedNotes(as, at)]);
    const all = Object.entries(tools).map(([name, t]) => ({
      name,
      description: t.description,
      input: t.input ?? { type: "object", properties: {} },
      ...(t.group ? { group: t.group } : {}),
      ...(t.annotations ? { annotations: t.annotations } : {}),
    }));
    return { as, plan: planTools(all, above, notes) };
  };
  const reached: Reached = [];
  const plain = plainMcp();
  let moves = 0;
  const resumedFor: (string | undefined)[] = [];
  const resumeConnections = new Map<string, string>();
  const script: LlmAdapter = {
    async *generate({ messages }) {
      if (replyScript) {
        const last = messages.at(-1);
        const said = last?.role === "user" && "text" in last ? last.text : "";
        const step = said?.endsWith("park")
          ? { name: "identity_check", input: {} }
          : said?.endsWith("notify-bob")
          ? {
            name: "send_message",
            input: { to: ["bob"], text: "Notify Bob", mode: "notify", in: "subthread" },
          }
          : said?.endsWith("check-connection")
          ? { name: "org_whoami", input: {} }
          : undefined;
        if (step) yield { type: "tool_call", call: { id: `r${++moves}`, ...step } };
        else yield { type: "text", text: "done" };
        return;
      }
      const at = moves++ % (plan.length + 1);
      if (at < plan.length) yield { type: "tool_call", call: { id: `c${moves}`, ...plan[at] } };
      else yield { type: "text", text: "done" };
    },
  };
  const kept = await store();
  const rt = await createRuntime({
    store: kept,
    fetch: server(reached, plain),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      accounts,
      webTools,
      mcpClient,
      routines,
      testWho,
      defineFeature({
        name: "app",
        actions: {
          // A connection as rc.84 made it: no catalog entry.
          "probe.uncatalog": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { connection: string }) => {
              const db = ctx.as().db;
              const doc = await db.collection("mcpConnection").findOne({ _id: input.connection });
              await db.collection("mcpServer").deleteOne({ _id: doc!.server as string });
              await db.collection("mcpConnection").updateOne({ _id: input.connection }, {
                $unset: { server: "" },
              });
              return {};
            },
          }),
          // What's kept of an entry and connections to it, secrets included (only as whether they're there).
          "probe.kept": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { server: string }) => {
              const db = ctx.as().db;
              const entry = await db.collection("mcpServer").findOne({ _id: input.server });
              const docs = await db.collection("mcpConnection").find({ server: input.server });
              return {
                entry: entry
                  ? { url: entry.url, clientId: entry.clientId ?? null, secret: !!entry.secret }
                  : null,
                connections: docs.map((d) => ({
                  person: d.person,
                  status: d.status,
                  url: d.url,
                  tokens: !!d.tokens,
                })),
              };
            },
          }),
          // A connection's fields set as given (a state from before a fix).
          "probe.patch": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { connection: string; set: Record<string, unknown> }) => {
              await ctx.as().db.collection("mcpConnection").updateOne({ _id: input.connection }, {
                $set: input.set,
              });
              return {};
            },
          }),
          // What one of the tools offered says it is.
          "probe.describe": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { space: string; for: string; tool: string }) =>
              (await planned(ctx, input)).plan.offered.find((t) => t.name === input.tool)
                ?.description ?? null,
          }),
          // What a turn with few tools is told of what's missing.
          "probe.notes": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { space: string; for: string }) =>
              ((await planned(ctx, input)).plan.told ?? []).join(" "),
          }),
          // One of the tools offered, run as a turn runs it (`call_tool`, the call it names).
          "probe.run": defineAction({
            input: { type: "object" },
            run: async (
              ctx,
              input: { space: string; for: string; tool: string; args?: unknown },
            ) => {
              const { as, plan } = await planned(ctx, input);
              if (!plan.offered.some((t) => t.name === input.tool)) {
                throw failure("not_offered", `no ${input.tool}`, { public: true });
              }
              if (input.tool === SEARCH_TOOLS) return searched(plan.found!, input.args);
              const call = input.tool === CALL_TOOL
                ? unwrapped(input.args, (name) => plan.found!.has(name))
                : { name: input.tool, input: (input.args ?? {}) as Record<string, unknown> };
              if (typeof call === "string") {
                throw failure(call.includes("No tool") ? "not_found" : "invalid", call, {
                  public: true,
                });
              }
              const ran = await runTool(as, call.name, call.input, {
                agent: "north",
                thread: "t",
                callId: `probe-${crypto.randomUUID()}`,
              } as never);
              if (ran.unchecked) throw failure("invalid", ran.output, { public: true });
              if (ran.error) throw ran.error;
              return ran.output;
            },
          }),
          // The tools an agent's turn is offered, where it works, for whom it works.
          "probe.tools": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { space: string; for: string }) =>
              (await planned(ctx, input)).plan.offered.map((t) => t.name).sort(),
          }),
        },
        resources: {
          shared: { thread: {}, message: {} },
          provider: { script: { adapter: "script" } },
          agents: {
            north: { instructions: "Lead.", model: "fake/echo", default: true },
            runner: {
              instructions: "Run.",
              model: "script/runner",
              tools: replyScript ? ["identity_check", "send_message"] : [],
            },
          },
          tools: {
            identity_check: tool({
              description: "Checks that a resumed turn acts for its original person.",
              run: async (_, ctx) => {
                if (ranAgain(ctx)) {
                  const who = personOf(ctx.actor);
                  resumedFor.push(who);
                  return await ctx.call<string>("mcp.use", {
                    connection: resumeConnections.get(who ?? "") ?? "no-connection",
                    tool: "whoami",
                  });
                }
                await question(ctx, { to: "ana", text: "Answer for Ana" });
                return "asked";
              },
            }),
          },
          mcpClient: { url: "https://app.pairz.test", key: "a-test-key", loopback: true, ...mcp },
          chat: { toolSearch: { above } },
        },
        adapters: { llm: { script } },
      }),
    ],
  });
  if (roles) {
    await rt.call("org.join", { person: "ana", role: "owner" });
    await rt.call("org.join", { person: "bob" });
    await rt.call("org.join", { person: "gus", role: "guest" });
  }
  const { space: launch } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
    actor: ana,
  });
  // Trusted code seats people (a person would invite them).
  for (const who of ["bob", "gus"]) {
    await rt.call("member.set", {
      space: launch,
      member: { kind: "person", id: who },
      role: "editor",
    });
  }
  // Who installs Launch's integrations: its manager, not an admin of the org.
  if (roles) await rt.call("org.join", { person: "cy" });
  await rt.call("member.set", {
    space: launch,
    member: { kind: "person", id: "cy" },
    role: "manager",
  });
  return { rt, reached, launch, resumedFor, resumeConnections, plain, store: kept };
}

const offered = (rt: Rt, space: string, who: string) =>
  rt.call<string[]>("probe.tools", { space, for: who });
const code = (work: Promise<unknown>) =>
  work.then(() => "none", (e) => (e as { code?: string }).code ?? String(e));
/** A request from outside, as `who`, to the REST API. */
const outside = (rt: Rt, who: Actor, path: string, init: RequestInit = {}) =>
  rt.fetch(
    new Request(`http://localhost/api/${path}`, {
      ...init,
      headers: { [TEST_ACTOR]: JSON.stringify(who), "content-type": "application/json" },
    }),
  );
const run = (rt: Rt, space: string, who: string, tool: string, args?: unknown) =>
  rt.call<string>("probe.run", { space, for: who, tool, args });
/** What `mcp_search` finds, by name. */
const find = async (rt: Rt, space: string, who: string, query: string) => {
  const said = await run(rt, space, who, SEARCH, { query });
  return said.startsWith("[") ? (JSON.parse(said) as { name: string }[]).map((t) => t.name) : [];
};
const calls = (reached: Reached) => reached.flatMap((r) => r.call ? [r.call] : []);
const TASK = "give the customer their money back for a charge";
const use = (rt: Rt, connection: string, tool: string, actor: Actor) =>
  rt.call<string>("mcp.use", { connection, tool }, { actor });
/** What installing and connecting answer: connected (or signing in), or waiting for the org's yes. */
type Done = Omit<McpConnected, "status" | "server"> & { server: string; status: string };
/**
 * A space's server, installed there by its manager (Cy: a member installs
 * nothing), then connected by `who` with their own account; or, when it
 * waits for the org's yes, that.
 */
async function installed(
  rt: Rt,
  input: { url: string; name: string; space: string; token?: string; tools?: string[] },
  who: Actor,
): Promise<Done> {
  const { token, tools, ...entry } = input;
  const added = await rt.call<{ server: string; status: string }>("mcp.add", {
    ...entry,
    tools: tools ?? ["*"],
  }, { actor: cy });
  if (added.status === "pending") return { connection: "", ...added };
  return await rt.call<Done>("mcp.connect", {
    server: added.server,
    ...(token ? { token } : {}),
  }, { actor: who });
}

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: personal addresses stay with their owner, respect policy, and stay out of chat`, async () => {
    const { rt, reached, launch } = await setup(store, { mcp: { settingsOnly: true } });
    try {
      const connect = (actor: Actor, token: string) =>
        rt.call<McpConnected | McpPending>(
          "mcp.connect",
          { url: SERVER, name: "mine", token },
          { actor },
        );
      const pending = await connect(bob, "bobs-fixture");
      assert(pending.status === "pending" && pending.server);
      assertEquals(reached, []);
      assertEquals(await rt.call("mcp.servers", {}, { actor: ana }), []);
      assertEquals(
        await code(rt.call("mcp.connect", { server: pending.server }, { actor: ana })),
        "not_found",
      );
      await rt.call("mcp.approve", { server: pending.server, yes: true }, { actor: ana });
      const bobs = await connect(bob, "bobs-fixture") as McpConnected;
      const anas = await connect(ana, "anas-fixture") as McpConnected;
      assertEquals([bobs.status, anas.status], ["connected", "connected"]);
      assert(bobs.connection !== anas.connection && bobs.server !== anas.server);
      // Settings-only also closes an existing catalog connection to agents.
      const org = await rt.call<{ server: string }>("mcp.add", {
        url: SERVER,
        name: "org",
        space: "*",
        tools: ["*"],
      }, { actor: ana });
      const legacy = await rt.call<McpConnected>("mcp.connect", {
        server: org.server,
        token: "legacy-fixture",
      }, { actor: bob });
      const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
        actor: bob,
      });
      const { space: ops } = await rt.call<{ space: string }>("space.create", { name: "Ops" }, {
        actor: bob,
      });
      reached.length = 0;
      assertEquals(await offered(rt, launch, "bob"), []);
      assertEquals(await offered(rt, personal, "bob"), []);
      for (const actor of [ana, gus, agentFor(bob, launch)]) {
        assertEquals(await code(use(rt, bobs.connection, "whoami", actor)), "not_found");
      }
      assertEquals(reached, []);
      assertEquals(
        await code(use(rt, legacy.connection, "whoami", agentFor(bob, launch))),
        "not_found",
      );
      assertEquals(reached, []);
      for (const space of [launch, ops, personal]) {
        assertEquals(await use(rt, bobs.connection, "whoami", { ...bob, in: space }), "ran whoami");
      }
      assertEquals(
        reached.filter((r) => r.call).map((r) => r.auth),
        Array(3).fill("Bearer bobs-fixture"),
      );
      await rt.call("member.remove", { space: launch, member: bob }, { actor: ana });
      reached.length = 0;
      assertEquals(
        await code(use(rt, bobs.connection, "whoami", { ...bob, in: launch })),
        "not_found",
      );
      assertEquals(reached, []);
      assertEquals(await use(rt, bobs.connection, "whoami", { ...bob, in: ops }), "ran whoami");
      await rt.call("mcp.set", { connection: bobs.connection, toolsOff: ["whoami"] }, {
        actor: bob,
      });
      assertEquals(await code(use(rt, bobs.connection, "whoami", bob)), "not_found");
      await rt.call("mcp.disconnect", { connection: bobs.connection }, { actor: bob });
      assertEquals(await code(use(rt, bobs.connection, "wipe", bob)), "not_found");
      reached.length = 0;
      assertEquals(await use(rt, anas.connection, "whoami", ana), "ran whoami");
      assertEquals(reached.filter((r) => r.call).map((r) => r.auth), ["Bearer anas-fixture"]);
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      reached.length = 0;
      assertEquals(await code(use(rt, anas.connection, "whoami", ana)), "not_found");
      assertEquals(await code(connect(bob, "bobs-fixture")), "forbidden");
      assertEquals(reached, []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: only the addressee resumes and a person's notification reply uses their own credentials`, async () => {
    const { rt, reached, launch, resumedFor, resumeConnections } = await setup(store, {
      replyScript: true,
    });
    try {
      const { server } = await rt.call<{ server: string }>("mcp.add", {
        url: SERVER,
        name: "org",
        space: "*",
        tools: ["*"],
      }, { actor: ana });
      for (const who of [ana, bob]) {
        const { connection } = await rt.call<McpConnected>("mcp.connect", {
          server,
          token: `${who.id}-fixture`,
        }, { actor: who });
        resumeConnections.set(who.id, connection);
      }
      await rt.call("member.set", {
        space: launch,
        member: { kind: "agent", id: "runner" },
        role: "editor",
      });
      const say = async (actor: Actor, text: string, thread?: string, replyTo?: string) => {
        const said = await rt.call<{ thread: string }>("chat.send", {
          ...(thread ? { thread } : { in: launch, to: ["runner"] }),
          ...(replyTo ? { replyTo } : {}),
          text,
        }, { actor });
        await rt.idle();
        return said.thread;
      };
      const history = (thread: string) =>
        rt.query<Message[]>("message.history", { thread }, { actor: ana });
      const parked = await say(ana, "park");
      const question = (await history(parked)).find((m) =>
        m.text === "Answer for Ana" && m.mode === "await"
      );
      assert(question, "Expected a question parked for Ana");
      reached.length = 0;
      // Another editor can reply in the thread; that reply is their own turn, not Ana's answer.
      await say(bob, "check-connection", parked, question._id);
      assertEquals(resumedFor, []);
      assertEquals(reached.filter((r) => r.call).map((r) => r.auth), ["Bearer bob-fixture"]);
      reached.length = 0;
      await say(ana, "yes", parked, question._id);
      assertEquals(resumedFor, ["ana"]);
      assertEquals(reached.filter((r) => r.call).map((r) => r.auth), ["Bearer ana-fixture"]);
      const notified = await say(ana, "notify-bob", parked);
      const notice = (await history(notified)).find((m) =>
        m.text === "Notify Bob" && m.mode === "notify"
      );
      assert(notice?.subthread, "The Notify message opened a subthread");
      reached.length = 0;
      await say(bob, "check-connection", notice.subthread, notice._id);
      assertEquals(reached.filter((r) => r.call).map((r) => r.auth), ["Bearer bob-fixture"]);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: OAuth URLs are returned to the person, never made by an agent`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const started = await rt.call<McpConnected>("mcp.connect", {
        url: SIGNIN.document,
        name: "signin",
        space: launch,
      }, { actor: ana });
      assertEquals(started.status, "signing_in");
      const state = new URL(started.authorize!).searchParams.get("state");
      assert(state);
      reached.length = 0;
      const input = { connection: started.connection };
      assertEquals(
        await code(rt.call("mcp.authorize", input, { actor: agentFor(ana, launch) })),
        "forbidden",
      );
      assertEquals(await code(rt.call("mcp.authorize", input, { actor: bob })), "not_found");
      assertEquals(
        await code(rt.call("mcp.callback", { state, code: "fake" }, { actor: bob })),
        "mcp_auth",
      );
      assertEquals(reached, []);
      const again = await rt.call<McpConnected>("mcp.authorize", input, { actor: ana });
      const current = new URL(again.authorize!).searchParams.get("state");
      assert(current);
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      reached.length = 0;
      assertEquals(
        await code(rt.call("mcp.callback", { state: current, code: "fake" }, { actor: ana })),
        "mcp_closed",
      );
      assertEquals(reached, []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a space's server waits for the org's yes, and nothing reaches it until someone connects`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      assertEquals(await rt.call("mcp.policy", {}, { actor: bob }), { spaces: "approval" });
      const asked = await installed(rt, {
        url: NOWHERE,
        name: "notes",
        space: launch,
      }, bob);
      assertEquals(asked.status, "pending");
      // A private address is refused at once, without waiting, and without a lookup.
      for (const url of ["https://10.0.0.8/mcp", "https://metadata.google.internal/mcp"]) {
        assertEquals(
          await code(
            installed(rt, { url, name: "inside", space: launch }, bob),
          ),
          "forbidden",
        );
      }
      // Waiting: not offered, not even as one to connect.
      assertEquals(await offered(rt, launch, "bob"), []);
      // Only who runs the org sees what waits, and answers.
      assertEquals(await code(rt.call("mcp.pending", {}, { actor: bob })), "forbidden");
      assertEquals(
        await code(rt.call("mcp.approve", { server: asked.server, yes: true }, { actor: bob })),
        "forbidden",
      );
      const waiting = await rt.call<{ server: string; url: string }[]>("mcp.pending", {}, {
        actor: ana,
      });
      assertEquals(waiting.map((w) => [w.server, w.url]), [[asked.server, NOWHERE]]);
      await rt.call("mcp.approve", { server: asked.server, yes: false }, { actor: ana });
      assertEquals(await rt.call("mcp.pending", {}, { actor: ana }), []);

      // Asked again, at a reachable address; approved with one tool of two.
      const again = await installed(rt, {
        url: SERVER,
        name: "notes",
        space: launch,
      }, bob);
      assertEquals(again.status, "pending");
      await rt.call("mcp.approve", { server: again.server, yes: true, tools: ["whoami"] }, {
        actor: ana,
      });
      assertEquals(reached, []);
      // Approved, not connected: one tool says where to connect it, for anyone in the space.
      assertEquals(await offered(rt, launch, "bob"), [LIST]);
      assertEquals(await offered(rt, launch, "gus"), [LIST]);
      const connected = await rt.call<McpConnected>("mcp.connect", {
        server: again.server,
        token: "bobs-token",
      }, { actor: bob });
      assertEquals(connected.status, "connected");
      assert(reached.length > 0 && !reached.some((r) => r.url !== SERVER));
      // The entry's limit: only what it allows is offered, or called.
      assertEquals(await offered(rt, launch, "bob"), ["notes_whoami"]);
      assertEquals(
        await use(rt, connected.connection, "whoami", agentFor(bob, launch)),
        "ran whoami",
      );
      assertEquals(await code(use(rt, connected.connection, "wipe", bob)), "not_found");
      // A person narrows it further; never wider.
      await rt.call("mcp.set", { connection: connected.connection, toolsOff: ["whoami"] }, {
        actor: bob,
      });
      assertEquals(await offered(rt, launch, "bob"), []);
      assertEquals(
        await code(use(rt, connected.connection, "whoami", agentFor(bob, launch))),
        "not_found",
      );
      await rt.call("mcp.set", { connection: connected.connection, toolsOff: [] }, { actor: bob });
      // Gus's turn never borrows Bob's sign-in.
      assertEquals(await offered(rt, launch, "gus"), [LIST]);
      assertEquals(
        await code(use(rt, connected.connection, "whoami", agentFor(gus, launch))),
        "not_found",
      );

      // A changed address waits again: nothing reaches it, and the old one's tools go.
      const before = reached.length;
      const moved = await installed(rt, {
        url: MOVED,
        name: "notes",
        space: launch,
      }, bob);
      assertEquals([moved.status, reached.length], ["pending", before]);
      assert(!reached.some((r) => r.url === MOVED));
      assertEquals(await offered(rt, launch, "bob"), []);
      // Who runs the org adds a space's without waiting.
      const own = await rt.call<McpConnected>("mcp.connect", {
        url: SERVER,
        name: "docs",
        space: launch,
        token: "anas-token",
      }, { actor: ana });
      assertEquals(own.status, "connected");
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: an org's server: each member connects their own, in every space; never a guest's`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const entry = { url: SERVER, name: "org", space: "*", tools: ["*"] };
      assertEquals(await code(rt.call("mcp.add", entry, { actor: bob })), "forbidden");
      const { server: org } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      // Added, holding no sign-in: nothing reached.
      assertEquals(reached, []);
      const { space: bobs } = await rt.call<{ space: string }>("space.personal", {}, {
        actor: bob,
      });
      assertEquals(await offered(rt, launch, "bob"), [LIST]);
      assertEquals(await offered(rt, bobs, "bob"), [LIST]);
      // A guest: not offered, not seen, can't connect it.
      assertEquals(await offered(rt, launch, "gus"), []);
      const seen = await rt.call<{ server: string }[]>("mcp.servers", {}, { actor: gus });
      assert(!seen.some((s) => s.server === org));
      assertEquals(
        await code(rt.call("mcp.connect", { server: org }, { actor: gus })),
        "not_found",
      );
      // Not shared: each connects their own.
      assertEquals(
        await code(rt.call("mcp.connect", { server: org, shared: true }, { actor: ana })),
        "forbidden",
      );
      const bobsOrg = await rt.call<McpConnected>("mcp.connect", {
        server: org,
        token: "bobs-token",
      }, { actor: bob });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami", "org_wipe"]);
      assertEquals(await offered(rt, bobs, "bob"), ["org_whoami", "org_wipe"]);
      reached.length = 0;
      assertEquals(
        await use(rt, bobsOrg.connection, "whoami", agentFor(bob, launch)),
        "ran whoami",
      );
      assert(reached.length > 0 && !reached.some((r) => r.auth !== "Bearer bobs-token"));
      // Ana, who added it, hasn't connected it: her turns don't get Bob's.
      assertEquals(await offered(rt, launch, "ana"), [LIST]);
      assertEquals(
        await code(use(rt, bobsOrg.connection, "whoami", agentFor(ana, launch))),
        "not_found",
      );
      // The org narrows it: what it leaves out is no tool, for anyone.
      await rt.call("mcp.add", { ...entry, tools: ["whoami"] }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami"]);
      assertEquals(await code(use(rt, bobsOrg.connection, "wipe", bob)), "not_found");
      // Removed: so are the connections to it.
      await rt.call("mcp.remove", { server: org }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: off takes away a space's servers, connected and shared too, and leaves the org's`, async () => {
    const { rt, launch } = await setup(store);
    try {
      assertEquals(
        await code(rt.call("mcp.policy", { spaces: "allowed" }, { actor: bob })),
        "forbidden",
      );
      await rt.call("mcp.policy", { spaces: "allowed" }, { actor: ana });
      // Allowed: a member connects without waiting.
      const notes = await installed(rt, {
        url: SERVER,
        name: "notes",
        space: launch,
        token: "bobs-token",
      }, bob);
      assertEquals(notes.status, "connected");
      // A service account: its space's managers only, and then anyone's in the space.
      assertEquals(
        await code(
          rt.call("mcp.set", { connection: notes.connection, shared: true }, { actor: bob }),
        ),
        "forbidden",
      );
      await rt.call("mcp.connect", {
        url: SERVER,
        name: "svc",
        space: launch,
        token: "service-token",
        shared: true,
      }, { actor: ana });
      const org = await rt.call<{ server: string }>("mcp.add", {
        url: SERVER,
        name: "org",
        space: "*",
        tools: ["*"],
      }, { actor: ana });
      // The org's servers are each person's own: never shared.
      assertEquals(
        await code(
          rt.call("mcp.connect", { server: org.server, token: "t", shared: true }, { actor: ana }),
        ),
        "forbidden",
      );
      await rt.call("mcp.connect", { server: org.server, token: "t" }, { actor: bob });
      assertEquals(await offered(rt, launch, "bob"), [
        "notes_whoami",
        "notes_wipe",
        "org_whoami",
        "org_wipe",
        "svc_whoami",
        "svc_wipe",
      ]);
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami", "org_wipe"]);
      assertEquals(await code(use(rt, notes.connection, "whoami", bob)), "not_found");
      for (const actor of [bob, ana]) {
        assertEquals(
          await code(
            rt.call("mcp.connect", { url: SERVER, name: "more", space: launch }, { actor }),
          ),
          "forbidden",
        );
      }
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: two people: one's connections serve their own turns, anywhere; another's turn only once shared with the space`, async () => {
    const { rt, launch, plain } = await setup(store);
    const ours = async (space: string, who: string) =>
      (await offered(rt, space, who)).filter((name) => /^(plain|mine)_/.test(name));
    try {
      await rt.call("mcp.policy", { spaces: "allowed" }, { actor: ana });
      const here = await rt.call<McpConnected>("mcp.connect", {
        url: PLAIN,
        name: "plain",
        space: launch,
        token: "ana-key",
      }, { actor: ana });
      const mine = await rt.call<McpConnected>("mcp.connect", {
        url: PLAIN,
        name: "mine",
        token: "ana-own",
      }, { actor: ana });
      assertEquals([here.status, mine.status], ["connected", "connected"]);
      const { space: ops } = await rt.call<{ space: string }>("space.create", { name: "Ops" }, {
        actor: ana,
      });
      // Ana's turns: her connection here, and her personal one, here and in any space of hers.
      assertEquals(await ours(launch, "ana"), [
        "mine_add",
        "mine_echo",
        "mine_note",
        "mine_whoami",
        "plain_add",
        "plain_echo",
        "plain_note",
        "plain_whoami",
      ]);
      assertEquals(await ours(ops, "ana"), [
        "mine_add",
        "mine_echo",
        "mine_note",
        "mine_whoami",
      ]);
      // What her own apps say, outside her Personal space, says it's hers (a note, not a gate).
      const hers = (app: string, said: string) => theirs("ana", app, said);
      assertEquals(
        await run(rt, launch, "ana", "plain_whoami"),
        hers("plain", "signed in with ana-key"),
      );
      assertEquals(
        await run(rt, ops, "ana", "mine_whoami"),
        hers("mine", "signed in with ana-own"),
      );
      assertEquals(await run(rt, launch, "ana", "plain_add", { a: 2, b: 3 }), hers("plain", "5"));
      // Bob's turns in the same space: neither is his, so neither is offered, nor reached.
      const calls = plain.calls.length;
      assertEquals(await ours(launch, "bob"), []);
      for (const connection of [here.connection, mine.connection]) {
        for (const actor of [agentFor(bob, launch), { ...bob, in: launch }]) {
          assertEquals(await code(use(rt, connection, "whoami", actor)), "not_found");
        }
      }
      // A personal connection is never shared; nor does a member share one.
      assertEquals(
        await code(
          rt.call("mcp.set", { connection: mine.connection, shared: true }, { actor: ana }),
        ),
        "forbidden",
      );
      assertEquals(plain.calls.length, calls);
      // Ana, who manages the space, shares hers: Bob's turns there use it, on her sign-in.
      await rt.call("mcp.set", { connection: here.connection, shared: true }, { actor: ana });
      assertEquals(await ours(launch, "bob"), [
        "plain_add",
        "plain_echo",
        "plain_note",
        "plain_whoami",
      ]);
      assertEquals(await run(rt, launch, "bob", "plain_whoami"), "signed in with ana-key");
      // One that changes something waits for a yes: of who asked, whoever's sign-in it is.
      const waits = await run(rt, launch, "bob", "plain_note", { text: "hi" });
      assert(/^Waiting for bob's yes to use note in plain/.test(waits), waits);
      assertEquals(plain.notes, []);
      const [asked] = await rt.query<Approval[]>("approval.pending", {}, { actor: bob });
      await rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: bob })
        .catch(() => {}); // No conversation "t" to say it in.
      assertEquals(await run(rt, launch, "bob", "plain_note", { text: "hi" }), "noted (1)");
      assertEquals(plain.notes, ["hi"]);
      // What the screens read: Bob sees it shared, Ana's; only Ana may share or unshare.
      type Here = {
        connections: {
          connection: string;
          mine: boolean;
          shared: boolean;
          owner: { id: string };
          in: string[];
          tools: { name: string; readOnly?: boolean }[];
        }[];
        manage: boolean;
      };
      const bobSees = await rt.call<Here>("mcp.here", { space: launch }, { actor: bob });
      assertEquals(
        bobSees.connections.map((c) => [c.connection, c.mine, c.shared, c.owner.id]),
        [[here.connection, false, true, "ana"]],
      );
      assertEquals(bobSees.manage, false);
      const tools = bobSees.connections[0].tools;
      assertEquals(tools.find((t) => t.name === "note")?.readOnly, false);
      assertEquals(tools.find((t) => t.name === "whoami")?.readOnly, true);
      const anaSees = await rt.call<Here>("mcp.here", { space: launch }, { actor: ana });
      assertEquals(
        anaSees.connections.map((c) => [c.connection, ...c.in]).sort(),
        [[here.connection, launch], [mine.connection, "personal:ana"]].sort(),
      );
      // The org's page has what its spaces see, not what's in anyone's Personal space.
      const all = await rt.call<Here>("mcp.here", { space: "*" }, { actor: ana });
      assertEquals(all.connections.map((c) => c.connection), [here.connection]);
      assertEquals(
        (await rt.call<Here>("mcp.here", { space: launch }, { actor: ana })).manage,
        true,
      );
      assert(!/tokens|secret/i.test(JSON.stringify([bobSees, anaSees])), "a secret showed");
      // Only in its space.
      const { space: bobs } = await rt.call<{ space: string }>("space.create", { name: "Bob's" }, {
        actor: bob,
      });
      assertEquals(await ours(bobs, "bob"), []);
      assertEquals(
        await code(use(rt, here.connection, "whoami", agentFor(bob, bobs))),
        "not_found",
      );
      // Its switches narrow it for everyone: a tool off, then the agent off.
      await rt.call("mcp.set", { connection: here.connection, toolsOff: ["add"] }, { actor: ana });
      assertEquals(await ours(launch, "bob"), [
        "plain_echo",
        "plain_note",
        "plain_whoami",
      ]);
      await rt.call("mcp.set", { connection: here.connection, off: ["north"] }, { actor: ana });
      assertEquals(await ours(launch, "bob"), []);
      assertEquals(
        await code(use(rt, here.connection, "whoami", agentFor(bob, launch))),
        "not_found",
      );
      // Unshared: Bob's turns lose it, Ana's keep it.
      await rt.call("mcp.set", { connection: here.connection, off: [], shared: false }, {
        actor: ana,
      });
      assertEquals(await ours(launch, "bob"), []);
      assertEquals(
        await run(rt, launch, "ana", "plain_whoami"),
        hers("plain", "signed in with ana-key"),
      );
      assertEquals(
        [...new Set(plain.calls.map((c) => c.key))].sort(),
        ["ana-key", "ana-own"],
      );
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: connections from before the catalog work on, and wait for the org's yes or no`, async () => {
    const { rt, launch } = await setup(store);
    try {
      await rt.call("mcp.policy", { spaces: "allowed" }, { actor: ana });
      const made: string[] = [];
      for (const name of ["old", "older"]) {
        const { connection } = await installed(rt, {
          url: SERVER,
          name,
          space: launch,
          token: "bobs-token",
        }, bob);
        await rt.call("probe.uncatalog", { connection });
        made.push(connection);
      }
      const [old, older] = made;
      await rt.call("mcp.policy", { spaces: "approval" }, { actor: ana });
      // Not cut off by approval: they work as they did.
      assertEquals(await offered(rt, launch, "bob"), [
        "old_whoami",
        "old_wipe",
        "older_whoami",
        "older_wipe",
      ]);
      // Seen by who runs the org, as existing.
      const waiting = await rt.call<{ connection?: string; status: string }[]>("mcp.pending", {}, {
        actor: ana,
      });
      assertEquals(
        waiting.map((w) => `${w.connection} ${w.status}`).sort(),
        [`${old} existing`, `${older} existing`].sort(),
      );
      assertEquals(
        await code(rt.call("mcp.approve", { connection: old, yes: true }, { actor: bob })),
        "forbidden",
      );
      // Yes: into the catalog, with the tools it may offer. No: gone.
      await rt.call("mcp.approve", { connection: old, yes: true, tools: ["whoami"] }, {
        actor: ana,
      });
      await rt.call("mcp.approve", { connection: older, yes: false }, { actor: ana });
      assertEquals(await rt.call("mcp.pending", {}, { actor: ana }), []);
      assertEquals(await offered(rt, launch, "bob"), ["old_whoami"]);
      assertEquals(await code(use(rt, older, "whoami", bob)), "not_found");
      const seen = await rt.call<{ name: string; connected: boolean }[]>("mcp.servers", {}, {
        actor: bob,
      });
      assertEquals(seen.map((s) => `${s.name} ${s.connected}`), ["old true"]);
      // Off: theirs go too.
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: the catalog and its policy are never written, or read, from outside`, async () => {
    const { rt, launch } = await setup(store);
    try {
      await rt.call("mcp.add", { url: SERVER, name: "org", space: "*", tools: ["*"] }, {
        actor: ana,
      });
      const bodies: [string, Record<string, unknown>][] = [
        ["mcpPolicy", { _id: "org", spaces: "allowed" }],
        ["mcpServer", {
          in: launch,
          name: "x",
          url: SERVER,
          status: "approved",
          tools: ["*"],
          by: "ana",
        }],
      ];
      for (const [collection, body] of bodies) {
        // Not even the org's owner.
        const wrote = await outside(rt, ana, `collections/${collection}`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        assertEquals(wrote.status, 403, `${collection}: ${await wrote.text()}`);
        const read = await outside(rt, ana, `collections/${collection}`);
        const listed = read.ok ? await read.json() as unknown[] : [];
        console.log(`${collection} read from outside:`, read.status, listed.length);
        assert(read.status < 500 && listed.length === 0, collection);
      }
      assertEquals(await rt.call("mcp.policy", {}, { actor: ana }), { spaces: "approval" });
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: approval waits only where someone can give it: without org roles, a server connects`, async () => {
    for (const roles of [false, true]) {
      const { rt, reached, launch } = await setup(store, { roles });
      try {
        const policy = roles ? "approval" : "allowed";
        assertEquals(await rt.call("mcp.policy", {}, { actor: bob }), { spaces: policy });
        const done = await installed(rt, {
          url: SERVER,
          name: "notes",
          space: launch,
        }, bob);
        assertEquals(done.status, roles ? "pending" : "connected");
        assertEquals(reached.length > 0, !roles);
      } finally {
        await rt.close();
      }
    }
  });

  for (const mode of ["direct", "search"] as const) {
    test(`${kind}: tools a server lists past the limit, or unusable, are counted and said (${mode})`, async () => {
      const { rt, launch } = await setup(store, {
        roles: false,
        mcp: { maxTools: 64 },
        above: mode === "direct" ? 100 : 16,
      });
      try {
        const done = await installed(rt, {
          url: BIG,
          name: "big",
          space: launch,
        }, bob);
        // 71 listed: the broken one skipped, 64 kept, the last 6 past the limit.
        assertEquals(done.tools?.length, 64);
        assertEquals(done.notLoaded, { limit: 6, unusable: 1 });
        const tools = await offered(rt, launch, "bob");
        assertEquals(tools.filter((t) => t.startsWith("big_")).length, mode === "direct" ? 64 : 0);
        // Few tools: told in its instructions; many: where it finds them.
        const said = mode === "direct"
          ? await rt.call<string>("probe.notes", { space: launch, for: "bob" })
          : await rt.call<string>("probe.describe", { space: launch, for: "bob", tool: SEARCH });
        assert(said.includes("big listed 7 tools not loaded"), said);
        assert(said.includes("6 past the most") && said.includes("1 unusable"), said);
        // Said in one place only: no search_tools with few, nothing in the instructions with many.
        assertEquals(tools.includes(SEARCH), mode === "search");
        if (mode === "search") {
          assertEquals(await rt.call<string>("probe.notes", { space: launch, for: "bob" }), "");
        }
        // A server with all its tools loaded says nothing of the kind.
        const small = await installed(rt, {
          url: SERVER,
          name: "notes",
          space: launch,
        }, bob);
        assertEquals(small.notLoaded, undefined);
        await rt.call("mcp.disconnect", { connection: done.connection }, { actor: bob });
        // Its entry stays, as one to connect again; the notice goes, from everywhere.
        assertEquals(await offered(rt, launch, "bob"), [LIST, "notes_whoami", "notes_wipe"]);
        assertEquals(await rt.call<string>("probe.notes", { space: launch, for: "bob" }), "");
      } finally {
        await rt.close();
      }
    });
  }

  test(`${kind}: past the threshold, a tool past the old limit is found by its job and called`, async () => {
    const { rt, reached, launch } = await setup(store, { roles: false });
    try {
      const done = await installed(rt, {
        url: BIG,
        name: "big",
        space: launch,
      }, bob);
      // All 70 loaded now (500 at most); the broken one said.
      assertEquals(done.tools?.length, 70);
      assertEquals(done.notLoaded, { limit: 0, unusable: 1 });
      assertEquals(await offered(rt, launch, "bob"), [CALL, SEARCH]);
      const said = await rt.call<string>("probe.describe", {
        space: launch,
        for: "bob",
        tool: SEARCH,
      });
      assert(said.includes("big (70)"), said);
      // Searching reaches no server; it finds the refund by what it does.
      reached.length = 0;
      const hits = JSON.parse(await run(rt, launch, "bob", SEARCH, { query: TASK }));
      assertEquals(reached, []);
      assertEquals(hits[0].name, "big_refund_payment");
      assertEquals(hits[0].input, REFUND.inputSchema);
      // A broad ask: 5 unless said, 10 at most.
      assertEquals((await find(rt, launch, "bob", "list the records")).length, 5);
      const most = await run(rt, launch, "bob", SEARCH, { query: "list the records", limit: 50 });
      assertEquals(JSON.parse(most).length, 10);
      assertEquals(await find(rt, launch, "bob", "refund"), ["big_refund_payment"]);
      // Called, as an object or as JSON in a string.
      assertEquals(
        await run(rt, launch, "bob", CALL, {
          name: "big_refund_payment",
          arguments: { charge_id: "ch_1", amount_cents: 500 },
        }),
        theirs("bob", "big", 'ran refund_payment {"charge_id":"ch_1","amount_cents":500}'),
      );
      assertEquals(
        await run(rt, launch, "bob", CALL, {
          name: "big_refund_payment",
          arguments: '{"charge_id":"ch_2"}',
        }),
        theirs("bob", "big", 'ran refund_payment {"charge_id":"ch_2"}'),
      );
      assertEquals(calls(reached), ["refund_payment", "refund_payment"]);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: arguments its schema refuses are stopped here, and never reach the server`, async () => {
    const { rt, reached, launch } = await setup(store, { roles: false });
    try {
      await installed(rt, { url: BIG, name: "big", space: launch }, bob);
      reached.length = 0;
      for (
        const args of [
          { amount_cents: 500 },
          { charge_id: 7 },
          { charge_id: "c", extra: 1 },
          "{not json",
        ]
      ) {
        assertEquals(
          await code(run(rt, launch, "bob", CALL, { name: "big_refund_payment", arguments: args })),
          "invalid",
        );
      }
      assertEquals(
        await code(run(rt, launch, "bob", CALL, { name: "big_no_such", arguments: {} })),
        "not_found",
      );
      assertEquals(reached, []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a tool switched off, by its person or the catalog, is neither found nor called`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const some = Array.from({ length: 20 }, (_, i) => `list_kind_${i}`);
      const entry = { url: BIG, name: "pay", space: "*", tools: ["refund_payment", ...some] };
      const { server } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      const mine = await rt.call<McpConnected>("mcp.connect", { server, token: "bobs-token" }, {
        actor: bob,
      });
      const refund = { name: "pay_refund_payment", arguments: { charge_id: "ch_1" } };
      assertEquals((await find(rt, launch, "bob", TASK))[0], "pay_refund_payment");
      // Its person switches it off.
      await rt.call("mcp.set", { connection: mine.connection, toolsOff: ["refund_payment"] }, {
        actor: bob,
      });
      reached.length = 0;
      assert(!(await find(rt, launch, "bob", TASK)).includes("pay_refund_payment"));
      assertEquals(await code(run(rt, launch, "bob", CALL, refund)), "not_found");
      assertEquals(calls(reached), []);
      await rt.call("mcp.set", { connection: mine.connection, toolsOff: [] }, { actor: bob });
      assertEquals(
        await run(rt, launch, "bob", CALL, refund),
        theirs("bob", "pay", 'ran refund_payment {"charge_id":"ch_1"}'),
      );
      // The catalog leaves it out.
      await rt.call("mcp.add", { ...entry, tools: some }, { actor: ana });
      reached.length = 0;
      assert(!(await find(rt, launch, "bob", TASK)).includes("pay_refund_payment"));
      assertEquals(await code(run(rt, launch, "bob", CALL, refund)), "not_found");
      assertEquals(calls(reached), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: search and call use each person's own connection; a routine's, its owner's`, async () => {
    const plan = [
      { name: SEARCH, input: { query: TASK } },
      { name: CALL, input: { name: "pay_refund_payment", arguments: { charge_id: "ch_r" } } },
    ];
    const { rt, reached, launch } = await setup(store, { plan });
    try {
      const entry = { url: BIG, name: "pay", space: "*", tools: ["*"] };
      const { server } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      const tokens = [[ana, "anas-token"], [bob, "bobs-token"]] as const;
      for (const [who, token] of tokens) {
        await rt.call("mcp.connect", { server, token }, { actor: who });
      }
      for (const [who, token] of tokens) {
        reached.length = 0;
        assertEquals((await find(rt, launch, who.id, TASK))[0], "pay_refund_payment");
        await run(rt, launch, who.id, CALL, {
          name: "pay_refund_payment",
          arguments: { charge_id: "c" },
        });
        assertEquals(calls(reached), ["refund_payment"]);
        assertEquals([...new Set(reached.map((r) => r.auth))], [`Bearer ${token}`]);
      }
      // A guest has none of it.
      assertEquals(
        await code(run(rt, launch, "gus", CALL, { name: "pay_refund_payment" })),
        "not_offered",
      );
      await rt.call("member.set", {
        space: launch,
        member: { kind: "agent", id: "runner" },
        role: "editor",
      });
      for (const [who, token] of tokens) {
        const { routine } = await rt.call<{ routine: string }>("routine.create", {
          in: launch,
          agent: "runner",
          text: "Refund charge ch_r.",
          schedule: { kind: "daily", time: "09:00" },
        }, { actor: who });
        reached.length = 0;
        const ran = await rt.call<{ outcome: string }>("routine.run", { routine }, { actor: who });
        await rt.idle();
        assertEquals(ran.outcome, "sent");
        assertEquals(calls(reached), ["refund_payment"]);
        assertEquals([...new Set(reached.map((r) => r.auth))], [`Bearer ${token}`]);
      }
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: at the threshold or under, tools are offered as they always were`, async () => {
    const { rt, launch } = await setup(store, { roles: false });
    try {
      await installed(rt, { url: `${BIG}?n=16`, name: "sixteen", space: launch }, bob);
      const sixteen = Array.from({ length: 16 }, (_, i) => `sixteen_list_kind_${i}`).sort();
      assertEquals(await offered(rt, launch, "bob"), sixteen);
      await installed(rt, { url: `${BIG}?n=1`, name: "one", space: launch }, bob);
      assertEquals(await offered(rt, launch, "bob"), [CALL, SEARCH]);
      const said = await rt.call<string>("probe.describe", {
        space: launch,
        for: "bob",
        tool: SEARCH,
      });
      assert(said.includes("sixteen (16)") && said.includes("one (1)"), said);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a routine's turn calls with its owner's sign-in, never another's`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const entry = { url: SERVER, name: "org", space: "*", tools: ["*"] };
      const { server } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      for (const [who, token] of [[ana, "anas-token"], [bob, "bobs-token"]] as const) {
        await rt.call("mcp.connect", { server, token }, { actor: who });
      }
      await rt.call("member.set", {
        space: launch,
        member: { kind: "agent", id: "runner" },
        role: "editor",
      });
      for (const [who, token] of [[bob, "bobs-token"], [ana, "anas-token"]] as const) {
        const { routine } = await rt.call<{ routine: string }>("routine.create", {
          in: launch,
          agent: "runner",
          text: "Who am I there?",
          schedule: { kind: "daily", time: "09:00" },
        }, { actor: who });
        reached.length = 0;
        const ran = await rt.call<{ outcome: string }>("routine.run", { routine }, {
          actor: who,
        });
        await rt.idle();
        assertEquals(ran.outcome, "sent");
        // It called the server, and only ever as its owner.
        assert(reached.length > 0);
        assertEquals([...new Set(reached.map((r) => r.auth))], [`Bearer ${token}`]);
      }
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: an entry's client is the one signed in with, even where the server would register (DCR) or read (CIMD) its own`, async () => {
    const { rt, reached, store: kept } = await setup(store);
    try {
      for (const [how, url] of Object.entries(SIGNIN)) {
        const { server } = await rt.call<{ server: string }>("mcp.add", {
          url,
          name: `corp-${how}`,
          space: "*",
          tools: ["*"],
          clientId: "the-orgs-app",
          clientSecret: "the-orgs-secret",
        }, { actor: ana });
        const started = await rt.call<McpConnected>("mcp.connect", { server }, { actor: bob });
        assertEquals([how, started.status, started.registration], [how, "signing_in", "typed"]);
        assertEquals(
          new URL(started.authorize!).searchParams.get("client_id"),
          "the-orgs-app",
          how,
        );
      }
      assert(!reached.some((r) => r.url.endsWith("/register")), "registered a client");
      // The client secret given is sealed, never written to the record as given.
      const record = JSON.stringify(await kept.events(0));
      assert(record.includes("mcp.add"), "mcp.add is on the record");
      assert(!record.includes("the-orgs-secret"), "the client secret is on the record");
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: an app that registers no clients (Google's): a person's own client ID and secret sign in, and the secret never shows again`, async () => {
    const { rt, reached } = await setup(store);
    try {
      const said = await rt.call("mcp.connect", { url: NO_REGISTRATION, name: "gmail" }, {
        actor: ana,
      }).then(() => "", (error) => String((error as Error).message));
      assert(/registers no clients by itself/.test(said), said);
      const started = await rt.call<McpConnected>("mcp.connect", {
        url: NO_REGISTRATION,
        name: "gmail",
        clientId: "anas-client.apps.example",
        clientSecret: "anas-client-secret",
      }, { actor: ana });
      assertEquals([started.status, started.registration], ["signing_in", "typed"]);
      const authorize = new URL(started.authorize!);
      assertEquals(authorize.searchParams.get("client_id"), "anas-client.apps.example");
      const here = await rt.call<{ callback?: string }>("mcp.here", {}, { actor: ana });
      assert(here.callback?.endsWith("/mcp-client/callback"), here.callback);
      assertEquals(authorize.searchParams.get("redirect_uri"), here.callback);
      await rt.call("mcp.callback", {
        state: authorize.searchParams.get("state"),
        code: "from-google",
      }, { actor: ana });
      const form = new URLSearchParams(reached.find((r) => r.form !== undefined)?.form);
      assertEquals(
        [form.get("client_id"), form.get("client_secret"), form.get("code")],
        ["anas-client.apps.example", "anas-client-secret", "from-google"],
      );
      const after = await rt.call<{ connections: { name: string; status: string }[] }>(
        "mcp.here",
        { space: "personal:ana" },
        { actor: ana },
      );
      assertEquals(
        after.connections.map((c) => [c.name, c.status]),
        [["gmail", "connected"]],
      );
      const servers = await rt.call("mcp.servers", {}, { actor: ana });
      assert(
        !JSON.stringify([here, after, servers]).includes("anas-client-secret"),
        "secret showed",
      );
      assert(!reached.some((r) => r.url.endsWith("/register")), "registered a client");
      // Signing in again ("Sign in again", "Finish sign-in") uses the same client.
      const again = await rt.call<McpConnected>("mcp.authorize", {
        connection: started.connection,
      }, { actor: ana });
      assertEquals(again.registration, "typed");
      const reauthorize = new URL(again.authorize!);
      assertEquals(reauthorize.searchParams.get("client_id"), "anas-client.apps.example");
      const before = reached.length;
      await rt.call("mcp.callback", {
        state: reauthorize.searchParams.get("state"),
        code: "again-from-google",
      }, { actor: ana });
      const form2 = new URLSearchParams(
        reached.slice(before).find((r) => r.form !== undefined)?.form,
      );
      assertEquals(
        [form2.get("client_id"), form2.get("client_secret"), form2.get("code")],
        ["anas-client.apps.example", "anas-client-secret", "again-from-google"],
      );
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a server that lists its tools to anyone but signs in (Gmail's) is signed in to, never "connected" without it`, async () => {
    const { rt, reached } = await setup(store);
    try {
      type Row = { connection: string; name: string; status: string; reason?: string };
      const rows = async () =>
        (await rt.call<{ connections: Row[] }>("mcp.here", { space: "personal:ana" }, {
          actor: ana,
        }))
          .connections;
      // No client of its own, at a server that registers none: said, and nothing kept as connected.
      const said = await rt.call("mcp.connect", { url: LISTS_OPENLY, name: "gmail" }, {
        actor: ana,
      }).then(() => "", (error) => String((error as Error).message));
      assert(/registers no clients by itself/.test(said), said);
      assertEquals(await rows(), []);
      const started = await rt.call<McpConnected>("mcp.connect", {
        url: LISTS_OPENLY,
        name: "gmail",
        clientId: "anas-client",
        clientSecret: "anas-secret",
      }, { actor: ana });
      assertEquals([started.status, started.registration], ["signing_in", "typed"]);
      assertEquals(new URL(started.authorize!).searchParams.get("client_id"), "anas-client");
      assertEquals((await rows()).map((r) => [r.name, r.status]), [["gmail", "signing_in"]]);

      // One kept "connected" with no sign-in (before this fix): refused, it says to sign in.
      await rt.call("probe.patch", {
        connection: started.connection,
        set: { status: "connected" },
      });
      assertEquals(await code(use(rt, started.connection, "whoami", ana)), "mcp_signin");
      assertEquals(
        (await rows()).map((r) => [r.status, r.reason]),
        [["needs_reconnect", "signed_out"]],
      );
      // "Sign in again" (connecting its server afresh) signs in, with its client.
      const again = await rt.call<McpConnected>("mcp.connect", { server: started.server }, {
        actor: ana,
      });
      const authorize = new URL(again.authorize!);
      assertEquals(authorize.searchParams.get("client_id"), "anas-client");
      await rt.call("mcp.callback", {
        state: authorize.searchParams.get("state"),
        code: "from-google",
      }, { actor: ana });
      assertEquals((await rows()).map((r) => r.status), ["connected"]);
      reached.length = 0;
      assertEquals(await use(rt, started.connection, "whoami", ana), "ran whoami");
      assertEquals(reached.filter((r) => r.call).map((r) => r.auth), ["Bearer signed-in"]);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: editing a server keeps its secret unless a new one is given, never shows it, and an address or client change signs everyone out`, async () => {
    const { rt, reached } = await setup(store);
    try {
      type Row = {
        connection: string;
        status: string;
        reason?: string;
        server?: string;
        editable: boolean;
        clientId?: string;
        hasSecret?: boolean;
      };
      const rows = async (actor: Actor) =>
        (await rt.call<{ connections: Row[] }>("mcp.here", { space: `personal:${actor.id}` }, {
          actor,
        }))
          .connections;
      const signIn = async (started: McpConnected, code: string) => {
        const at = new URL(started.authorize!);
        const before = reached.length;
        await rt.call("mcp.callback", { state: at.searchParams.get("state"), code }, {
          actor: ana,
        });
        return new URLSearchParams(reached.slice(before).find((r) => r.form !== undefined)?.form);
      };
      const started = await rt.call<McpConnected>("mcp.connect", {
        url: NO_REGISTRATION,
        name: "gmail",
        clientId: "client-1",
        clientSecret: "secret-1",
      }, { actor: ana });
      await signIn(started, "first");
      const server = started.server!;
      const kept = () => rt.call<Kept>("probe.kept", { server });
      type Kept = {
        entry: { url: string; clientId: string | null; secret: boolean } | null;
        connections: { person: string; status: string; url: string; tokens: boolean }[];
      };
      assertEquals((await kept()).connections.map((c) => [c.status, c.tokens]), [[
        "connected",
        true,
      ]]);
      const [row] = await rows(ana);
      assertEquals(
        [row.server, row.editable, row.clientId, row.hasSecret],
        [server, true, "client-1", true],
      );

      // Someone else's personal server: not theirs to see, edit or remove.
      for (const actor of [bob, gus]) {
        assertEquals(
          await code(rt.call("mcp.edit", { server, url: MOVED }, { actor })),
          "not_found",
        );
        assertEquals(await code(rt.call("mcp.remove", { server }, { actor })), "not_found");
      }

      // The same address and client, no secret: nothing changed, the sign-in stands.
      const same = await rt.call(
        "mcp.edit",
        { server, url: NO_REGISTRATION, clientId: "client-1" },
        {
          actor: ana,
        },
      );
      assertEquals((same as { changed: boolean }).changed, false);
      assertEquals((await kept()).connections.map((c) => [c.status, c.tokens]), [[
        "connected",
        true,
      ]]);

      // A new secret replaces it: the sign-in goes, and the next one uses the new secret.
      const changed = await rt.call("mcp.edit", { server, clientSecret: "secret-2" }, {
        actor: ana,
      });
      assertEquals((await kept()).entry, {
        url: NO_REGISTRATION,
        clientId: "client-1",
        secret: true,
      });
      assertEquals((await kept()).connections.map((c) => [c.status, c.tokens]), [[
        "needs_reconnect",
        false,
      ]]);
      const here = await rt.call("mcp.here", {}, { actor: ana });
      const servers = await rt.call("mcp.servers", {}, { actor: ana });
      const shown = JSON.stringify([changed, same, here, servers]);
      assert(!/secret-1|secret-2/.test(shown), "a secret showed");
      assertEquals((await rows(ana)).map((r) => [r.status, r.reason]), [[
        "needs_reconnect",
        "changed",
      ]]);
      const form = await signIn(
        await rt.call<McpConnected>("mcp.connect", { server }, { actor: ana }),
        "second",
      );
      assertEquals([form.get("client_id"), form.get("client_secret")], ["client-1", "secret-2"]);
      // Left out, the saved secret stays: a changed client id alone keeps none of the old client's.
      await rt.call("mcp.edit", { server, clientId: "client-2" }, { actor: ana });
      assertEquals((await kept()).entry, {
        url: NO_REGISTRATION,
        clientId: "client-2",
        secret: false,
      });

      // A new address: no sign-in carries over, and nothing reaches it until its person signs in.
      const before = reached.length;
      await rt.call("mcp.edit", { server, url: LISTS_OPENLY, clientSecret: "secret-3" }, {
        actor: ana,
      });
      assertEquals(reached.length, before);
      assertEquals(
        (await kept()).connections.map((c) => [c.url, c.status, c.tokens]),
        [[LISTS_OPENLY, "needs_reconnect", false]],
      );
      assertEquals(await code(use(rt, started.connection, "whoami", ana)), "mcp_signin");
      // No client: none, and no secret.
      await rt.call("mcp.edit", { server, clientId: "" }, { actor: ana });
      assertEquals((await kept()).entry, { url: LISTS_OPENLY, clientId: null, secret: false });
      // Removing it takes the entry, its secret and the connection.
      await rt.call("mcp.remove", { server }, { actor: ana });
      assertEquals(await kept(), { entry: null, connections: [] });
      assertEquals(await rows(ana), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a space's server: who added it or manages there edits or removes it, for everyone connected; nobody else`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const asked = await installed(rt, {
        url: SERVER,
        name: "notes",
        space: launch,
      }, bob);
      const server = asked.server;
      await rt.call("mcp.approve", { server, yes: true }, { actor: ana });
      const bobs = await rt.call<McpConnected>("mcp.connect", { server, token: "bobs" }, {
        actor: bob,
      });
      const anas = await rt.call<McpConnected>("mcp.connect", { server, token: "anas" }, {
        actor: ana,
      });
      type Row = { connection: string; editable: boolean };
      const editable = async (actor: Actor) =>
        (await rt.call<{ connections: Row[] }>("mcp.here", { space: launch }, { actor }))
          .connections.map((r) => r.editable);
      assertEquals(await editable(bob), [false]);
      assertEquals(await editable(ana), [true]);
      // Gus works there, but neither added it nor manages there.
      await rt.call<McpConnected>("mcp.connect", { server, token: "gus" }, { actor: gus })
        .catch(() => undefined);
      assertEquals(
        await code(rt.call("mcp.edit", { server, url: MOVED }, { actor: gus })),
        "forbidden",
      );
      assertEquals(await code(rt.call("mcp.remove", { server }, { actor: gus })), "forbidden");

      // Who added it moves it: it waits again for the org's yes, and nobody's sign-in carries over.
      reached.length = 0;
      const moved = await rt.call<{ status: string }>("mcp.edit", { server, url: MOVED }, {
        actor: cy,
      });
      assertEquals(moved.status, "pending");
      assertEquals(reached, []);
      const kept = await rt.call<{
        connections: { person: string; status: string; url: string; tokens: boolean }[];
      }>("probe.kept", { server });
      assertEquals(
        kept.connections.filter((c) => c.person !== "gus").map((c) => [c.url, c.status, c.tokens])
          .sort(),
        [[MOVED, "needs_reconnect", false], [MOVED, "needs_reconnect", false]],
      );
      for (const [c, who] of [[bobs, bob], [anas, ana]] as const) {
        assertEquals(await code(use(rt, c.connection, "whoami", who)), "not_found");
      }
      assertEquals(reached, []);
      // Its space's manager removes it, everyone's connections with it.
      await rt.call("mcp.remove", { server }, { actor: ana });
      assertEquals(await rt.call("probe.kept", { server }), { entry: null, connections: [] });
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: integrations: who installs where, how each mode is used, and where each stands for whom`, async () => {
    const { rt, launch } = await setup(store);
    try {
      /** Where each integration stands for someone (`mcp.here`): its state, and whom it waits on or acts as. */
      const standing = async (who: Actor, space?: string) =>
        Object.fromEntries(
          (await rt.call<{ integrations: McpIntegration[] }>("mcp.here", space ? { space } : {}, {
            actor: who,
          })).integrations.map((
            row,
          ) => [row.name, `${row.state} ${row.waitingOn ?? row.as?.id ?? ""}`.trim()]),
        );
      const entry = { url: PLAIN, name: "each", space: launch, tools: ["*"] };
      // A member installs nothing in a space, nor for everyone; only a space has one account for all.
      assertEquals(await code(rt.call("mcp.add", entry, { actor: bob })), "forbidden");
      assertEquals(
        await code(rt.call("mcp.add", { ...entry, space: "*" }, { actor: bob })),
        "forbidden",
      );
      assertEquals(
        await code(rt.call("mcp.add", { ...entry, space: "*", mode: "space" }, { actor: ana })),
        "invalid",
      );

      // Each person signs in: it needs each of them, until they connect their own.
      const each = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      assertEquals((await standing(bob, launch)).each, "needs_you");
      await rt.call("mcp.connect", { server: each.server }, { actor: bob });
      assertEquals((await standing(bob, launch)).each, "ready bob");
      assertEquals((await standing(ana, launch)).each, "needs_you");

      // One account for the space: its manager connects it, and everyone's agents there use it.
      const team = await rt.call<{ server: string }>(
        "mcp.add",
        { ...entry, name: "team", mode: "space" },
        { actor: ana },
      );
      assertEquals((await standing(bob, launch)).team, "waiting manager");
      assertEquals((await standing(ana, launch)).team, "needs_you");
      assertEquals(
        await code(rt.call("mcp.connect", { server: team.server }, { actor: bob })),
        "forbidden",
      );
      await rt.call("mcp.connect", { server: team.server }, { actor: ana });
      assertEquals((await standing(bob, launch)).team, "ready ana");
      assert((await offered(rt, launch, "bob")).includes("team_whoami"));
      assertEquals(await run(rt, launch, "bob", "team_whoami"), "signed in with no key");

      // No sign-in, for everyone: an admin turns it on; anyone in the org uses it, anywhere; a guest doesn't.
      const open = await rt.call<{ server: string }>(
        "mcp.add",
        { ...entry, name: "open", space: "*", mode: "none" },
        { actor: ana },
      );
      // Checked at install: on for everyone, nobody's connection; there's nothing to connect.
      assertEquals((await standing(bob, launch)).open, "ready");
      assertEquals(
        await code(rt.call("mcp.connect", { server: open.server }, { actor: ana })),
        "invalid",
      );
      assertEquals(await run(rt, launch, "bob", "open_whoami"), "signed in with no key");
      assertEquals(await run(rt, launch, "ana", "open_whoami"), "signed in with no key");
      // Nobody signs in: no client either.
      assertEquals(
        await code(rt.call("mcp.edit", { server: open.server, clientId: "x" }, { actor: ana })),
        "invalid",
      );
      assertEquals((await standing(bob)).open, "ready");
      assert((await offered(rt, launch, "bob")).includes("open_whoami"));
      assert(!(await offered(rt, launch, "gus")).some((t) => t.startsWith("open_")));
      assertEquals((await standing(gus, launch)).open, undefined);
      // Narrowed, its mode unsaid: it stays as it was, on for everyone.
      await rt.call("mcp.add", { ...entry, name: "open", space: "*", tools: ["whoami"] }, {
        actor: ana,
      });
      assertEquals((await standing(bob, launch)).open, "ready");
      // One that asks for a sign-in isn't installed as needing none.
      assertEquals(
        await code(
          rt.call("mcp.add", { ...entry, name: "asks", url: SIGNIN.dynamic, mode: "none" }, {
            actor: ana,
          }),
        ),
        "mcp_signs_in",
      );
      assertEquals((await standing(ana, launch)).asks, undefined);
      // Moved to one that asks for a sign-in: refused, and left where it was, still working.
      assertEquals(
        await code(
          rt.call("mcp.edit", { server: open.server, url: SIGNIN.dynamic }, { actor: ana }),
        ),
        "mcp_signs_in",
      );
      assertEquals(
        (await rt.call<{ entry: { url: string } }>("probe.kept", { server: open.server })).entry
          .url,
        new URL(entry.url).toString(),
      );
      assertEquals((await standing(bob, launch)).open, "ready");
      assertEquals(await run(rt, launch, "bob", "open_whoami"), "signed in with no key");

      // Its sign-in server registers no clients: it needs its setup, by who may change it; then each connects.
      const google = await rt.call<{ server: string }>(
        "mcp.add",
        { ...entry, name: "google", url: NO_REGISTRATION },
        { actor: ana },
      );
      assertEquals(
        await code(rt.call("mcp.connect", { server: google.server }, { actor: bob })),
        "mcp_setup",
      );
      assertEquals((await standing(ana, launch)).google, "needs_setup");
      assertEquals((await standing(bob, launch)).google, "waiting manager");
      await rt.call("mcp.edit", { server: google.server, clientId: "acme-client" }, { actor: ana });
      assertEquals((await standing(bob, launch)).google, "needs_you");
      // Then installed so nobody signs in: its client and secret go with the sign-in.
      await rt.call("mcp.edit", { server: google.server, clientSecret: "acme-secret" }, {
        actor: ana,
      });
      await rt.call("mcp.add", { ...entry, name: "google", mode: "none" }, { actor: ana });
      assertEquals(
        (await rt.call<{ entry: { url: string; clientId: string | null; secret: boolean } }>(
          "probe.kept",
          {
            server: google.server,
          },
        )).entry,
        { url: new URL(entry.url).toString(), clientId: null, secret: false },
      );

      // Another mode ends every sign-in to it: the space's one account is gone, each connects their own.
      await rt.call("mcp.add", { ...entry, name: "team", mode: "each" }, { actor: ana });
      assertEquals((await standing(bob, launch)).team, "needs_you");
      assert(!(await offered(rt, launch, "bob")).includes("team_whoami"));
    } finally {
      await rt.close();
    }
  });
}
