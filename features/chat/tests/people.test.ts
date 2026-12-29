/**
 * Tagging someone (`@maria-santos`): a space's people have a word made from
 * their name, which a page lists and `chat.send` reads; whom it names is told
 * once (`mention`, and their devices), if they may read it, until they open
 * the conversation.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { test } from "../../../testing/mod.ts";
import { join } from "../../spaces/tests/join.ts";
import { push, vapidKeys } from "../../push/mod.ts";
import type { Mention } from "../collections/mention.ts";
import type { Team } from "../contract.ts";
import { ana, archiveKit, bob, carla, eve, type Kit } from "./archive-kit.ts";

type Who = { kind: "person"; id: string };
const other: Who = { kind: "person", id: "other-bob" };

/** What waits for someone, as their page reads it. */
const page = defineFeature({
  name: "page",
  views: { mentions: (_, ctx) => ctx.db.collection<Mention>("mention").find({}).value ?? [] },
});
const waiting = async (k: Kit, actor: Who) => {
  const seen = k.runtime.observe<Mention[]>("mentions", {}, { actor });
  const read = await seen.ready;
  seen.close();
  return read.status === "ready" ? read.value : [];
};
const lastOf = async (k: Kit, thread: string) =>
  (await k.messages(thread)).filter((m) => !m.private).at(-1)!;

/** The shop, with Bob and Eve named, and a channel there. */
const shop = (
  fn: (k: Kit, plan: string) => Promise<void>,
  options: { features?: Feature[]; fetch?: typeof fetch } = {},
) =>
  archiveKit(async (k) => {
    await k.runtime.call("person.set", { person: "bob", name: "Bob Núñez" });
    await k.runtime.call("person.set", { person: "eve", name: "Eve" });
    const { thread } = await k.runtime.call<{ thread: string }>("chat.open", {
      in: k.shop,
      title: "plan",
      channel: true,
    }, { actor: ana });
    await fn(k, thread);
  }, { ...options, features: [page, ...(options.features ?? [])] });

const people = (k: Kit, actor: Who | typeof carla) =>
  k.runtime.query<Team>("thread.agents", { in: k.shop }, { actor }).then((team) => team.people);

test("a space's people, each by a word made from their name, but whoever asks", async () => {
  await shop(async (k) => {
    assertEquals(await people(k, ana as Who), [
      { id: "bob", name: "Bob Núñez", handle: "bob-nunez" },
      { id: "eve", name: "Eve", handle: "eve" },
    ]);
    // Two of one name, and one called as an agent: numbered.
    await join(k.runtime, k.shop, other, "editor", ana);
    await k.runtime.call("person.set", { person: other.id, name: "Bob Nunez" });
    await k.runtime.call("person.set", { person: "eve", name: "Scout" });
    assertEquals((await people(k, ana as Who)).map((one) => one.handle).sort(), [
      "bob-nunez",
      "bob-nunez-2",
      "scout-2",
    ]);
  });
});

test("whoever isn't of the space isn't told who is", async () => {
  await shop(async (k) => {
    assertEquals(await people(k, { kind: "person", id: "stranger" }), []);
    await assertRejects(() => people(k, carla));
  });
});

test("tagging a person: it goes to them, no agent answers, and it waits once until they open it", async () => {
  await shop(async (k, plan) => {
    const before = { ...k.calls };
    await k.send({ thread: plan, text: "@bob-nunez can you look? @bob-nunez" }, ana);
    const said = await lastOf(k, plan);
    assertEquals([said.from, said.to], ["ana", ["bob"]]);
    assertEquals(k.calls, before, "no agent was woken");
    assertEquals(
      (await waiting(k, bob as Who)).map(({ _id: _, ...m }) => m),
      [{ owner: "bob", message: said._id, thread: plan, from: "ana", at: said.at }],
    );
    // Theirs alone: neither who wrote it nor anyone else there reads it.
    assertEquals([await waiting(k, ana as Who), await waiting(k, eve as Who)], [[], []]);
    // Another's opening the channel leaves it; theirs takes it off.
    await k.runtime.call("chat.seen", { thread: plan }, { actor: eve });
    assertEquals((await waiting(k, bob as Who)).length, 1);
    await k.runtime.call("chat.seen", { thread: plan }, { actor: bob });
    assertEquals(await waiting(k, bob as Who), []);
  });
});

test("a person and an agent tagged: the agent answers, the person is told; one's own word is text", async () => {
  await shop(async (k, plan) => {
    await k.send({ thread: plan, text: "@scout @eve and @bob-nunez" }, bob);
    const [said, answer] = await k.messages(plan);
    assertEquals([said.to, answer.from], [["scout", "eve"], "scout"]);
    assertEquals((await waiting(k, eve as Who)).length, 1);
    assertEquals(await waiting(k, bob as Who), []);
  });
});

test("whom a message names can read it, or it's plain text; one written to a stranger tells nobody", async () => {
  await shop(async (k, plan) => {
    const stranger: Who = { kind: "person", id: "stranger" };
    await k.runtime.call("person.set", { person: "stranger", name: "Stranger" });
    await k.send({ thread: plan, text: "@stranger hello" }, ana);
    assertEquals((await k.messages(plan))[0].to, ["lead"]);
    await k.send({ thread: plan, text: "hello there", to: ["stranger"] }, ana);
    assertEquals(await waiting(k, stranger), []);
    // Said by a contact, a tag is text: they name nobody of the team's.
    await k.send({ thread: k.carlas, text: "@bob-nunez are you there?" }, carla);
    assertEquals(await waiting(k, bob as Who), []);
  });
});

test("whom a message names has their devices told, once; whoever can't read it doesn't", async () => {
  const sent: string[] = [];
  const keys = { ...await vapidKeys(), contact: "mailto:ops@example.com" };
  const point = async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]) as CryptoKeyPair;
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    return btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_")
      .replace(/=+$/, "");
  };
  await shop(async (k, plan) => {
    for (const id of ["bob", "eve", "stranger"]) {
      await k.runtime.call("push.subscribe", {
        endpoint: `https://push.example.com/${id}`,
        keys: { p256dh: await point(), auth: "a".repeat(22) },
      }, { actor: { kind: "person", id } });
    }
    await k.send({ thread: plan, text: "@bob-nunez look", to: ["bob", "stranger"] }, ana);
    assertEquals(sent, ["https://push.example.com/bob"]);
  }, {
    features: [push, defineFeature({ name: "keys", resources: { push: keys } })],
    fetch: (url) => {
      sent.push(String(url));
      return Promise.resolve(new Response(null, { status: 201 }));
    },
  });
});
