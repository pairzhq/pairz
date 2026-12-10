/**
 * Importing existing users, all or nothing: an app's Action brings people
 * from the system it replaces, each with their roles (the org's, and the
 * app's own records: employee, customer) and the password hash that system
 * kept, in one transaction. Identity's Actions join it (`person.set`,
 * `password.import`, `org.join`), so a failure midway leaves nothing behind:
 * no person, no account, no role, no record of the app's. An admin's new
 * password in a transaction ends the person's sessions only once it commits.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  failure,
  type Runtime,
  setClientAddress,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { ORG } from "../../spaces/contract.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { passwordSignIn } from "../mod.ts";
import { test } from "../../../testing/mod.ts";

/** Someone as the old system kept them. */
type Legacy = {
  id: string;
  name: string;
  email?: string;
  username: string;
  hash: string;
  roles: ("employee" | "customer")[];
  admin?: boolean;
};

const boss: Actor = { kind: "person", id: "boss" };
const record = defineCollection({
  schema: {
    type: "object",
    properties: { person: { type: "string" }, since: { type: "string" } },
    required: ["person"],
  },
});

/** The app: its people's records, and the import and a password reset, each one transaction. */
const staff = defineFeature({
  name: "staff",
  collections: { employee: record, customer: record },
  actions: {
    "people.import": defineAction({
      description: "Brings in the old system's people, with their roles and passwords",
      allow: (actor) => actor.kind === "person" && actor.id === boss.id,
      transaction: true,
      // Their hashes stay off the record; everything it writes is on it.
      private: ["people"],
      input: {
        type: "object",
        properties: { people: { type: "array", items: { type: "object" } } },
        required: ["people"],
      },
      run: async (ctx, input: { people: Legacy[] }) => {
        for (const p of input.people) {
          await ctx.call("person.set", { person: p.id, name: p.name, email: p.email });
          await ctx.call("password.import", {
            person: p.id,
            identifier: p.username,
            hash: p.hash,
          });
          await ctx.call("org.join", { person: p.id, role: p.admin ? "admin" : "member" });
          for (const role of p.roles) {
            await ctx.db.collection(role).insertOne({ _id: p.id, person: p.id });
          }
        }
        return { imported: input.people.length };
      },
    }),
    "staff.reset": defineAction({
      description: "Gives an employee a new password",
      allow: (actor) => actor.kind === "person" && actor.id === boss.id,
      transaction: true,
      private: ["password"],
      input: {
        type: "object",
        properties: {
          person: { type: "string" },
          username: { type: "string" },
          password: { type: "string" },
        },
        required: ["person", "username", "password"],
      },
      run: async (ctx, input: { person: string; username: string; password: string }) => {
        await ctx.call("password.set", {
          person: input.person,
          identifier: input.username,
          password: input.password,
        });
        await ctx.db.collection("employee").updateOne(
          { _id: input.person },
          { $set: { since: "2026-12-10" } },
        );
        if (input.password === "rolled-back") throw failure("stopped", "Stopped midway.");
      },
    }),
  },
});

async function start() {
  const store = memoryStore();
  const rt = await createRuntime({
    store,
    features: [spaces, identity, contacts, passwordSignIn, staff],
  });
  return { rt, store };
}

/** Signs in on the page, as a browser does: the person, and the session's cookie. */
async function signIn(rt: Runtime, identifier: string, password: string) {
  const response = await rt.fetch(setClientAddress(
    new Request("http://localhost/signin/password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    }),
    "203.0.113.7",
  ));
  const said = await response.json() as { person?: string };
  return {
    status: response.status,
    person: said.person,
    cookie: response.headers.get("set-cookie"),
  };
}

/** Who a session cookie proves. */
const whoIs = (rt: Runtime, cookie: string) => {
  const pair = cookie.split(";")[0];
  return rt.query<Actor | null>("credential.actor", { secret: pair.slice(pair.indexOf("=") + 1) });
};

// PHP's password_hash("rasmuslerdorf"): bcrypt, cost 10.
const BCRYPT = "$2y$10$.vGA1O9wmRjrwAVXD98HNOgsNpDczlqm3Jq7KnEd1rVAGv3Fykk1a";
const ana: Legacy = {
  id: "emp-1",
  name: "Ana Lima",
  email: "ana@example.com",
  username: "ana",
  hash: BCRYPT,
  roles: ["employee", "customer"],
  admin: true,
};
const bia: Legacy = { id: "emp-2", name: "Bia", username: "bia", hash: "", roles: ["customer"] };

test("an import that fails midway leaves no person, account, role or record behind", async () => {
  const { rt, store } = await start();
  try {
    const before = (await store.events(0)).length;
    // The second person's hash is one nobody reads (an unsalted MD5): the whole import fails.
    const md5 = { ...bia, hash: "5f4dcc3b5aa765d61d8327deb882cf99" };
    await assertRejects(
      () => rt.call("people.import", { people: [ana, md5] }, { actor: boss }),
      Error,
      "not a password hash",
    );
    assertEquals(await store.find("person", {}), []);
    assertEquals(await store.find("password_login", {}), []);
    assertEquals(await store.find("member", { space: ORG }), []);
    assertEquals([await store.find("employee", {}), await store.find("customer", {})], [[], []]);
    assertEquals((await signIn(rt, "ana", "rasmuslerdorf")).status, 401);
    // On the record: the import's call and its failure, and no write of it.
    const logged = (await store.events(0)).slice(before);
    assertEquals(
      logged.filter((e) => e.type.endsWith(".created") || e.type.endsWith(".updated")),
      [],
    );
    assert(logged.some((e) => e.type === "action.failed" && e.data.action === "people.import"));
  } finally {
    await rt.close();
  }
});

test("an import brings people with their roles and legacy hashes, on the record without them", async () => {
  const { rt, store } = await start();
  try {
    // Bia's, as an app on Pairz 0.x kept it: a salt and a PBKDF2-SHA256, in hex.
    const legacy = {
      ...bia,
      hash: "00112233445566778899aabbccddeeff:" +
        "f4c7b1ec7e0f3c9b0d5c1d8b5f1e8a3c2b6d9e0f1a2b3c4d5e6f708192a3b4c5",
    };
    assertEquals(
      await rt.call("people.import", { people: [ana, legacy] }, { actor: boss }),
      { imported: 2 },
    );
    assertEquals(await rt.query("person.profile", { person: "emp-1" }), {
      name: "Ana Lima",
      email: "ana@example.com",
    });
    const roles = await store.find("member", { space: ORG });
    assertEquals(
      roles.map((m) => [m.member, m.role]).sort(),
      [["person:emp-1", "admin"], ["person:emp-2", "member"]],
    );
    assertEquals((await store.find("employee", {})).map((d) => d._id), ["emp-1"]);
    assertEquals((await store.find("customer", {})).map((d) => d._id).sort(), ["emp-1", "emp-2"]);
    // Ana signs in with the password she had there.
    const signed = await signIn(rt, "ana", "rasmuslerdorf");
    assertEquals([signed.status, signed.person], [200, "emp-1"]);
    // On the record: the import and every write it made, and no hash anywhere in it.
    const log = JSON.stringify(await store.events(0));
    assert(log.includes('"action":"people.import"'));
    assert(log.includes("password_login.created"));
    assert(!log.includes(BCRYPT) && !log.includes(legacy.hash), "A hash is in the log");
  } finally {
    await rt.close();
  }
});

test("a new password in a transaction ends the person's sessions only once it commits", async () => {
  const { rt } = await start();
  try {
    await rt.call("people.import", { people: [ana] }, { actor: boss });
    const signed = await signIn(rt, "ana", "rasmuslerdorf");
    const reset = (password: string) =>
      rt.call("staff.reset", { person: "emp-1", username: "ana", password }, { actor: boss });
    // Rolled back: her password and her session stay.
    await assertRejects(() => reset("rolled-back"), Error, "Stopped midway.");
    assertEquals((await whoIs(rt, signed.cookie!))?.id, "emp-1");
    assertEquals((await signIn(rt, "ana", "rasmuslerdorf")).status, 200);
    // Committed: the new one signs in, and her sessions ended with it.
    await reset("a-new-password");
    assertEquals(await whoIs(rt, signed.cookie!), null);
    assertEquals((await signIn(rt, "ana", "rasmuslerdorf")).status, 401);
    assertEquals((await signIn(rt, "ana", "a-new-password")).status, 200);
  } finally {
    await rt.close();
  }
});
