/**
 * Partners, by the directory's routes: a link is remembered by the browser
 * that follows it, and the personal org and the first team org made there are
 * the partner's for good. Someone who has a personal org keeps it as it is,
 * an invitation takes nothing, and a name that's nobody's, an ended one's or
 * a forged one's changes nothing and says nothing. The link goes to the app's
 * front page and nowhere else. An org's runtime asks who brought it, as that
 * stands now; its people never see the terms, nor change whose it is. Only
 * platform staff make, change, end and list partners.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Runtime,
  type Store,
} from "pairz";
import { env, tempFile, temporary, test } from "pairz/testing";
import { memoryStore } from "pairz/stores/memory";
import { postgresStore } from "pairz/stores/postgres";
import { sqliteStore } from "pairz/stores/sqlite";
import { identity } from "pairz/features/identity";
import { directory, type OrgInfo, type OrgPartner } from "../mod.ts";
import { browser, served } from "./orgs-served.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const TERMS = { percent: 10, keep: 2 };
const STAFF = { directory: { staff: ["sam@example.com"], partners: { terms: TERMS } } };

/** An app with Lee's org a partner, by the link /join/lee. */
async function withLee(resources: Record<string, Record<string, unknown>> = STAFF) {
  const app = await served({
    resources,
    features: () => [
      defineFeature({
        name: "asks",
        actions: {
          // What the app's own code in an org is told, for tests: an app never answers people this.
          "asks.partner": defineAction({
            run: (ctx) =>
              (ctx.resources.directory as unknown as { partner(): Promise<OrgPartner | null> })
                .partner(),
          }),
        },
      }),
    ],
  });
  const { dir } = app;
  const { org } = await dir.call<{ org: string }>("org.create", { name: "Lee's", by: "lee" });
  await dir.call("partner.create", {
    partner: "lee",
    org,
    title: "Lee's studio",
    plugin: "reviews",
    plugins: [{ name: "reviews", version: "1.2.0" }, { name: "notes" }],
  });
  return { ...app, lees: org };
}

const infoOf = (dir: Runtime, org: string) => dir.query<OrgInfo | null>("org.info", { org });
const partnerOf = async (dir: Runtime, org: string) => (await infoOf(dir, org))?.partner?.name;

/** The cookie a response sets for whose link it was, whole. */
const remembered = (response: Response) =>
  response.headers.getSetCookie().find((c) => /^(?:__Host-)?partner=/.test(c));

test("partners: a new person by a link has a personal org of the partner's, and a team org after", async () => {
  const app = await withLee();
  const { dir, orgs } = app;
  try {
    const ana = browser(dir);
    const followed = await ana.page("/join/Lee");
    assertEquals([followed.status, followed.headers.get("location")], [302, "/"]);
    const cookie = remembered(followed)!;
    assert(/^partner=lee; HttpOnly; SameSite=Lax; Path=\/; Max-Age=2592000$/.test(cookie), cookie);

    // Signed up from there: her own org is the partner's, and the link still counts.
    const personal = (await ana.signIn("ana@example.com"))!;
    assertEquals(await partnerOf(dir, personal), "lee");
    assertEquals(ana.jar.get("partner"), "lee");

    // The team org she makes next is too, and uses the link up: a later one isn't.
    const team = await (await ana.send("POST", "/orgs", { name: "Acme" })).json();
    assertEquals(await partnerOf(dir, team.org.id), "lee");
    assert(!ana.jar.has("partner"));
    const later = await (await ana.send("POST", "/orgs", { name: "Later" })).json();
    assertEquals(await partnerOf(dir, later.org.id), undefined);

    // The org's own code is told who brought it, whole; an org nobody brought, nothing.
    const told = async (org: string) => await (await orgs.get(org))!.call("asks.partner", {});
    assertEquals(await told(team.org.id), {
      name: "lee",
      title: "Lee's studio",
      plugin: "reviews",
      plugins: [{ name: "reviews", version: "1.2.0" }, { name: "notes" }],
      terms: TERMS,
    });
    assertEquals(await told(later.org.id), null);
  } finally {
    await app.close();
  }
});

test("partners: someone who has a personal org keeps it as it is; their next team org is the partner's", async () => {
  const app = await withLee();
  const { dir } = app;
  try {
    const ana = browser(dir);
    const personal = (await ana.signIn("ana@example.com"))!;
    await ana.page("/join/lee");
    await (await ana.page("/")).body?.cancel();
    assertEquals(await partnerOf(dir, personal), undefined);
    // Asked for again, as a first sign-in that raced another would: the one she has, unchanged.
    const again = await dir.call("org.create", {
      name: "ana",
      kind: "personal",
      by: "ana@example.com",
      partner: "lee",
    });
    assertEquals(again, { org: personal, created: false });
    assertEquals(await partnerOf(dir, personal), undefined);
    const team = await (await ana.send("POST", "/orgs", { name: "Acme" })).json();
    assertEquals(await partnerOf(dir, team.org.id), "lee");
  } finally {
    await app.close();
  }
});

test("partners: joining an org by invitation takes nothing from the link, nor uses it", async () => {
  const app = await withLee();
  const { dir } = app;
  try {
    const { org: acme } = await dir.call<{ org: string }>("org.create", { name: "Acme", by: "z" });
    await dir.call("invite.send", { org: acme, email: "bob@example.com", role: "member", by: "z" });
    const bob = browser(dir);
    await bob.signIn("bob@example.com");
    await bob.page("/join/lee");
    const { invites } = await (await bob.send("GET", "/orgs")).json();
    const joined = await bob.send("POST", "/orgs/invites/answer", {
      invite: invites[0].id,
      accept: true,
    });
    assertEquals(joined.status, 200);
    assertEquals(await partnerOf(dir, acme), undefined);
    assertEquals(bob.jar.get("partner"), "lee");
  } finally {
    await app.close();
  }
});

test("partners: an unknown link, an ended one, and odd addresses go to / with nothing remembered", async () => {
  const app = await withLee();
  const { dir } = app;
  try {
    await dir.call("org.create", { name: "Old", by: "old", id: "o-old" });
    await dir.call("partner.create", { partner: "old", org: "o-old", title: "Old" });
    await dir.call("partner.end", { partner: "old", ended: true });
    const ana = browser(dir);
    for (
      const path of [
        "/join/nobody",
        "/join/old",
        "/join/",
        "/join//evil.example",
        "/join/https://evil.example/",
        "/join/lee/https://evil.example",
        "/join/lee%0d%0aset-cookie:x=1",
        "/join/%E0%A4%A",
        `/join/${"a".repeat(5000)}`,
        "/join/nobody?to=https://evil.example&partner=lee",
      ]
    ) {
      const answer = await ana.page(path);
      assertEquals([answer.status, answer.headers.get("location")], [302, "/"], path);
      assertEquals(answer.headers.getSetCookie(), [], path);
      assertEquals(await answer.text(), "", path);
    }
    // One followed before stays, whatever wrong one is followed after; a slash at the end is fine.
    await ana.page("/join/lee/");
    await ana.page("/join/nobody");
    assertEquals(ana.jar.get("partner"), "lee");
    // The last good one followed counts.
    await dir.call("partner.end", { partner: "old", ended: false });
    await ana.page("/join/old");
    assertEquals(ana.jar.get("partner"), "old");
    assertEquals((await ana.send("POST", "/join/lee", {})).status, 405);
  } finally {
    await app.close();
  }
});

test("partners: a picture or a frame's request for the link isn't someone following it", async () => {
  const app = await withLee();
  try {
    const get = (headers: Record<string, string>) =>
      app.dir.fetch(new Request("http://localhost:8800/join/lee", { headers }));
    const picture = await get({ "sec-fetch-mode": "no-cors", "sec-fetch-dest": "image" });
    assertEquals([picture.status, remembered(picture)], [302, undefined]);
    const fetched = await get({ accept: "*/*" });
    assertEquals(remembered(fetched), undefined);
    assert(remembered(await get({ accept: "text/html" })));
    // Over https the cookie is this host's alone, and only sent there.
    const secure = await app.dir.fetch(
      new Request("https://app.example.com/join/lee", {
        headers: { "sec-fetch-mode": "navigate" },
      }),
    );
    assert(/^__Host-partner=lee; .*; Secure$/.test(remembered(secure)!));
  } finally {
    await app.close();
  }
});

test("partners: a forged cookie, or one whose link ended since, makes an org of nobody's", async () => {
  const app = await withLee();
  const { dir } = app;
  try {
    for (const forged of ["nobody", "LEE", "../lee", "a".repeat(600), "o-1", "{$ne:1}"]) {
      const ana = browser(dir);
      ana.jar.set("partner", forged);
      const personal = (await ana.signIn(`ana-${crypto.randomUUID().slice(0, 6)}@example.com`))!;
      assertEquals(await partnerOf(dir, personal), undefined, forged);
      const made = await ana.send("POST", "/orgs", { name: "Acme" });
      assertEquals(made.status, 200, forged);
      assertEquals(await partnerOf(dir, (await made.json()).org.id), undefined, forged);
    }
    const bob = browser(dir);
    await bob.page("/join/lee");
    await dir.call("partner.end", { partner: "lee", ended: true });
    const personal = (await bob.signIn("bob@example.com"))!;
    assertEquals(await partnerOf(dir, personal), undefined);
  } finally {
    await app.close();
  }
});

test("partners: an org's own people never change whose it is, nor see the terms", async () => {
  const app = await withLee();
  const { dir, orgs } = app;
  try {
    const ana = browser(dir);
    await ana.page("/join/lee");
    await ana.signIn("ana@example.com");
    const { org } = await (await ana.send("POST", "/orgs", { name: "Acme" })).json();
    const asAna: Actor = { kind: "person", id: "ana@example.com" };

    // In her org: her page is told which org it is, and nothing of the partner.
    const acme = (await orgs.get(org.id))!;
    const me = await acme.call("org.me", {}, { actor: asAna });
    assert(!/lee|percent|partner/i.test(JSON.stringify(me)), JSON.stringify(me));
    assert(!/lee|percent/i.test(await (await ana.send("GET", "/orgs")).text()));
    await acme.call("org.rename", { name: "Acme 2" }, { actor: asAna });

    // At the directory: neither its Actions, nor its collections, nor its queries.
    for (
      const [action, input] of [
        ["org.create", { name: "x", by: "ana@example.com", partner: "lee" }],
        ["partner.list", {}],
        ["partner.change", { partner: "lee", title: "Mine", terms: { percent: 100 } }],
        ["partner.end", { partner: "lee", ended: true }],
        ["partner.create", { partner: "ana", org: org.id, title: "Ana", terms: TERMS }],
      ] as const
    ) {
      const refused = await ana.send("POST", `/api/actions/${action}`, input);
      assert([403, 404].includes(refused.status), `${action}: ${refused.status}`);
    }
    for (
      const [method, path, body] of [
        ["GET", "/api/collections/partner"],
        ["GET", "/api/collections/partner/lee"],
        ["GET", "/api/collections/org"],
        ["POST", "/api/collections/partner", { _id: "ana", org: org.id, title: "A" }],
        ["PATCH", "/api/collections/partner/lee", { $set: { title: "Mine" } }],
        ["PATCH", `/api/collections/org/${org.id}`, { $set: { partner: "other" } }],
        ["GET", `/api/queries/org.info?org=${org.id}`],
        ["GET", "/api/queries/partner.joinable?partner=lee"],
      ] as const
    ) {
      const refused = await ana.send(method, path, body);
      const said = await refused.text();
      assert(refused.status >= 400, `${method} ${path}: ${refused.status} ${said}`);
      assert(!said.includes("Lee's"), said);
    }
    const kept = await infoOf(dir, org.id);
    assertEquals([kept?.name, kept?.partner?.name, kept?.partner?.title], [
      "Acme 2",
      "lee",
      "Lee's studio",
    ]);
  } finally {
    await app.close();
  }
});

test("partners: new terms reach an org that's open at once; an ended partner keeps its orgs", async () => {
  const app = await withLee();
  const { dir, orgs } = app;
  try {
    const { org } = await dir.call<{ org: string }>("org.create", {
      name: "Acme",
      by: "ana",
      partner: "lee",
    });
    const acme = (await orgs.get(org))!;
    const told = () => acme.call<OrgPartner | null>("asks.partner", {});
    assertEquals((await told())?.terms, TERMS);
    await dir.call("partner.change", {
      partner: "lee",
      title: "Lee & Co",
      terms: { percent: 20 },
    });
    assertEquals(await told(), {
      name: "lee",
      title: "Lee & Co",
      plugins: [],
      terms: { percent: 20 },
    });
    await dir.call("partner.end", { partner: "lee", ended: true });
    assertEquals((await told())?.name, "lee");

    // Its own org gone, the link ends, and the orgs it brought are still its orgs.
    await dir.call("partner.end", { partner: "lee", ended: false });
    await dir.call("org.delete", { org: app.lees });
    assertEquals(await dir.query("partner.joinable", { partner: "lee" }), false);
    assertEquals((await told())?.name, "lee");
  } finally {
    await app.close();
  }
});

test("partners: staff make, change, end and list them; what can't be one is refused in words", async () => {
  const app = await withLee();
  const { dir } = app;
  try {
    const sam = browser(dir);
    await sam.signIn("sam@example.com");
    const ask = async (action: string, input: unknown) => {
      const answer = await sam.send("POST", `/api/actions/${action}`, input);
      return { status: answer.status, body: await answer.json() };
    };
    const { org } = await dir.call<{ org: string }>("org.create", { name: "Kay's", by: "kay" });
    const made = await ask("partner.create", { partner: " Kay-Co ", org, title: " Kay " });
    assertEquals(made, { status: 200, body: { partner: "kay-co" } });
    await dir.call("org.create", { name: "Acme", by: "ana", partner: "kay-co" });
    await dir.call("org.create", { name: "Beta", by: "bob", partner: "kay-co" });

    const { body } = await ask("partner.list", {});
    assertEquals(body.terms, TERMS);
    assertEquals(
      body.partners.map((p: Record<string, unknown>) => [
        p.partner,
        p.orgName,
        p.title,
        p.terms,
        p.brought,
        p.by,
      ]),
      [
        ["kay-co", "Kay's", "Kay", TERMS, 2, "sam@example.com"],
        ["lee", "Lee's", "Lee's studio", TERMS, 0, "system"],
      ],
    );
    const { orgs } = (await ask("org.list", {})).body;
    assertEquals(orgs.filter((o: { partner?: string }) => o.partner).length, 2);

    const refusals: [string, Record<string, unknown>, RegExp][] = [
      ["partner.create", { partner: "lee", org: "o-new", title: "x" }, /No such org/],
      ["partner.create", { partner: "kay-2", org, title: "x" }, /partner already: “kay-co”/],
      ["partner.create", { partner: "Staff", org, title: "x" }, /can't be a partner's link/],
      ["partner.create", { partner: "a b", org, title: "x" }, /2 to 40 letters/],
      ["partner.change", { partner: "kay-co", title: "  ", terms: TERMS }, /isn't blank/],
      ["partner.change", { partner: "kay-co", title: "K", plugin: "a", terms: TERMS }, /approved/],
      ["partner.change", {
        partner: "kay-co",
        title: "K",
        plugins: [{ name: "a", version: "1.0.0" }, { name: "a" }],
        terms: TERMS,
      }, /twice/],
      ["partner.change", { partner: "kay-co", title: "K", terms: { percent: 101 } }, /percent/],
      ["partner.change", { partner: "none", title: "K", terms: TERMS }, /No such partner/],
      ["partner.end", { partner: "none", ended: true }, /No such partner/],
    ];
    for (const [action, input, words] of refusals) {
      const { status, body } = await ask(action, input);
      assert(status >= 400 && status < 500, `${action} ${JSON.stringify(input)}: ${status}`);
      assert(words.test(JSON.stringify(body)), `${words}: ${JSON.stringify(body)}`);
    }
    // A name taken stays taken, for another org too.
    const { org: other } = await dir.call<{ org: string }>("org.create", { name: "O", by: "o" });
    await dir.call("partner.end", { partner: "kay-co", ended: true });
    const taken = await ask("partner.create", { partner: "kay-co", org: other, title: "x" });
    assert(/already a partner's link/.test(JSON.stringify(taken.body)), JSON.stringify(taken.body));
  } finally {
    await app.close();
  }
});

/** Every store: a server's Postgres only when the tests are given one. */
const STORES: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  ...(POSTGRES
    ? {
      postgres: () =>
        postgresStore({ url: POSTGRES, schema: `p_${crypto.randomUUID().slice(0, 8)}` }),
    }
    : {}),
};

for (const [kind, store] of Object.entries(STORES)) {
  test(`partners, in ${kind}: terms are said, never assumed; an org is one partner, once`, async () => {
    const dir = await createRuntime({
      store: await temporary(store()),
      features: [identity, directory],
    });
    try {
      const orgOf = (name: string, partner?: string) =>
        dir.call<{ org: string }>("org.create", {
          name,
          by: name,
          ...(partner ? { partner } : {}),
        }).then((made) => made.org);
      const org = await orgOf("Lee");
      await assertRejects(
        () => dir.call("partner.create", { partner: "lee", org, title: "Lee" }),
        Error,
        "Say the partner's share",
      );
      const terms = { percent: 5 };
      // Asked twice at once, by two staff members: one partner.
      const asked = await Promise.allSettled(
        ["lee", "lee-2"].map((partner) =>
          dir.call("partner.create", { partner, org, title: "Lee", terms })
        ),
      );
      assertEquals(asked.filter((a) => a.status === "fulfilled").length, 1);
      const list = () =>
        dir.call<{ partners: { partner: string; brought: number; terms: unknown }[] }>(
          "partner.list",
          {},
        ).then((l) => l.partners.map((p) => [p.brought, p.terms]));
      assertEquals(await list(), [[0, terms]]);
      const [{ partner }] = (await dir.call<{ partners: { partner: string }[] }>(
        "partner.list",
        {},
      )).partners;
      const brought = await orgOf("Acme", partner);
      assertEquals(await partnerOf(dir, brought), partner);
      assertEquals(await partnerOf(dir, await orgOf("Beta", "nobody")), undefined);
      await dir.call("partner.end", { partner, ended: true });
      assertEquals(await partnerOf(dir, await orgOf("Gama", partner)), undefined);
      assertEquals(await partnerOf(dir, brought), partner);
      assertEquals(await list(), [[1, terms]]);
    } finally {
      await dir.close();
    }
  });
}
