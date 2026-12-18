/**
 * The messages people opened subthreads under before rc.107
 * (`chat.upgradeFirstReplies`): the deploy gives each the reply that opened
 * its subthread, as rc.107 writes it; a dry run only says so, and a second
 * run changes nothing.
 */
import { assertEquals } from "@std/assert";
import { type Actor, createRuntime, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

/** A release before this one: its upgrades don't run by themselves. */
const before = { ...chat, upgrades: [] };

const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
};

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: a subthread a person opened before rc.107 says its first reply on its message`, async () => {
    const open = place();
    // A message, and a person's reply under it, which opened a subthread.
    const first = await createRuntime({ store: await open(), features: [models, before] });
    const send = (input: Record<string, unknown>) =>
      first.call<{ thread: string; message: string }>("chat.send", { from: "ana", ...input });
    const { message: root } = await send({ text: "the plan", to: [] });
    const { thread: sub, message: reply } = await send({ under: root, text: "why?" });
    await first.idle();
    await first.close();
    // As rc.106 left it: the message says its subthread, not which reply opened it.
    let store = await open();
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.update("message", { _id: root }, { $unset: { firstReply: "" } });
    });
    const doc = async () => (await store.findOne("message", { _id: root })) as Message;
    assertEquals([(await doc()).subthread, (await doc()).firstReply], [sub, undefined]);
    // A dry run says what it would do, and writes nothing.
    const quiet = await createRuntime({ store, features: [models, before] });
    try {
      const dry = await quiet.call("chat.upgradeFirstReplies", { dryRun: true }, {
        actor: maintainer,
      });
      assertEquals(dry, { subthreads: 1, replied: 1, marked: 0 });
      assertEquals((await doc()).firstReply, undefined);
    } finally {
      await quiet.close();
    }
    // The deploy: it runs as the runtime starts.
    store = await open();
    const runtime = await createRuntime({ store, features: [models, chat] });
    try {
      assertEquals((await doc()).firstReply, reply);
      const again = await runtime.call("chat.upgradeFirstReplies", {}, { actor: maintainer });
      assertEquals(again, { subthreads: 1, replied: 1, marked: 0 });
    } finally {
      await runtime.close();
    }
  });
}
