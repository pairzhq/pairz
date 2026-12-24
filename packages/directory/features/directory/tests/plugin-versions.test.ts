/**
 * Plugin versions approved to set prices: staff approve one exactly as it is,
 * by its content's hash; an org's runtime asks whether that very one is, and
 * content changed since, another version, or an approval taken back isn't.
 * Only platform staff approve, take back and list.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import { type Actor, defineAction, defineFeature } from "pairz";
import { test } from "pairz/testing";
import type { ExactPlugin } from "../mod.ts";
import { browser, served } from "./orgs-served.ts";

const hash = (letter: string) => letter.repeat(64);
const V1: ExactPlugin = { plugin: "reviews", version: "1.0.0", hash: hash("a") };

const withStaff = () =>
  served({
    resources: { directory: { staff: ["sam@example.com"] } },
    features: () => [
      defineFeature({
        name: "asks",
        actions: {
          "asks.approved": defineAction({
            input: { type: "object" },
            run: (ctx, input) =>
              (ctx.resources.directory as unknown as {
                pluginApproved(version: ExactPlugin): Promise<boolean>;
              }).pluginApproved(input as unknown as ExactPlugin),
          }),
        },
      }),
    ],
  });

test("plugin versions: approved exactly, asked by an org, and taken back at once", async () => {
  const app = await withStaff();
  const { dir, orgs } = app;
  try {
    const { org } = await dir.call<{ org: string }>("org.create", { name: "Acme", by: "ana" });
    const acme = (await orgs.get(org))!;
    const approved = (version: ExactPlugin) => acme.call<boolean>("asks.approved", { ...version });
    assertEquals(await approved(V1), false);
    await dir.call("pluginVersion.approve", V1);
    assertEquals(await approved(V1), true);
    // The same version with anything changed in it, another version, another name: not it.
    assertEquals(await approved({ ...V1, hash: hash("b") }), false);
    assertEquals(await approved({ ...V1, version: "1.0.1" }), false);
    assertEquals(await approved({ ...V1, plugin: "notes" }), false);

    await dir.call("pluginVersion.withdraw", { hash: V1.hash });
    assertEquals(await approved(V1), false);
    await assertRejects(
      () => dir.call("pluginVersion.withdraw", { hash: V1.hash }),
      Error,
      "No such approval",
    );
    await dir.call("pluginVersion.approve", V1);
    assertEquals(await approved(V1), true);
  } finally {
    await app.close();
  }
});

test("plugin versions: a version is one content while it's approved, and a content one version", async () => {
  const app = await withStaff();
  const { dir } = app;
  try {
    await dir.call("pluginVersion.approve", V1);
    await dir.call("pluginVersion.approve", V1);
    await assertRejects(
      () => dir.call("pluginVersion.approve", { ...V1, hash: hash("b") }),
      Error,
      "approved with other content",
    );
    await assertRejects(
      () => dir.call("pluginVersion.approve", { ...V1, version: "2.0.0" }),
      Error,
      "That content is reviews 1.0.0",
    );
    await dir.call("pluginVersion.withdraw", { hash: V1.hash });
    await dir.call("pluginVersion.approve", { ...V1, hash: hash("b") });
    const { versions } = await dir.call<{ versions: { hash: string; withdrawn?: string }[] }>(
      "pluginVersion.list",
      {},
    );
    assertEquals(versions.map((v) => [v.hash, !!v.withdrawn]), [[hash("b"), false], [
      hash("a"),
      true,
    ]]);
  } finally {
    await app.close();
  }
});

test("plugin versions: staff's only, on the record as theirs", async () => {
  const app = await withStaff();
  const { dir, orgs } = app;
  try {
    const sam = browser(dir);
    await sam.signIn("sam@example.com");
    const ana = browser(dir);
    const personal = (await ana.signIn("ana@example.com"))!;
    for (
      const [action, input] of [
        ["pluginVersion.approve", V1],
        ["pluginVersion.withdraw", { hash: V1.hash }],
        ["pluginVersion.list", {}],
      ] as const
    ) {
      assertEquals((await ana.send("POST", `/api/actions/${action}`, input)).status, 403, action);
    }
    assertEquals((await ana.send("GET", "/api/collections/pluginVersion")).status, 403);
    const query = `/api/queries/pluginVersion.approved?${new URLSearchParams({ ...V1 })}`;
    assertEquals((await ana.send("GET", query)).status, 403);
    // Nor in her own org, which she runs.
    const asAna: Actor = { kind: "person", id: "ana@example.com" };
    const hers = (await orgs.get(personal))!;
    await assertRejects(() => hers.call("pluginVersion.approve", { ...V1 }, { actor: asAna }));

    assertEquals((await sam.send("POST", "/api/actions/pluginVersion.approve", V1)).status, 200);
    const short = await sam.send("POST", "/api/actions/pluginVersion.approve", {
      ...V1,
      hash: "a",
    });
    assert(short.status >= 400 && short.status < 500, String(short.status));
    await sam.send("POST", "/api/actions/pluginVersion.withdraw", { hash: V1.hash });
    const { versions } = await (await sam.send("POST", "/api/actions/pluginVersion.list", {}))
      .json();
    assertEquals([versions[0].by, versions[0].withdrawnBy], ["sam@example.com", "sam@example.com"]);
  } finally {
    await app.close();
  }
});
