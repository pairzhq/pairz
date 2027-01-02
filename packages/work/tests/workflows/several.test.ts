/**
 * A workflow several spaces see: one process, each space with its own cards. Who reads, works on,
 * shares and takes away what; who sees every card, and what that leaves as it was; a space that
 * comes off and back; cards for several spaces; and links between cards, which never say what
 * their reader can't see. Ana runs the org; Alpha and Beta are squads, and Management watches.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import type { Actor, Runtime } from "pairz";
import type {
  Card,
  LinkedCard,
  Links,
  Pointing,
  Workflow,
} from "../../features/workflows/contract.ts";
import { ana, failure, outputs, start, stores } from "./start.ts";

const person = (id: string): Actor => ({ kind: "person", id });
/** An agent at work for someone, in a space, `*`, or a channel. */
const north = (id: string, at: string): Actor => ({
  kind: "agent",
  id: "north",
  for: person(id),
  in: at,
});

/** Who's who: each one's spaces and role there, and their role in the org. */
const PEOPLE: Record<string, [org: string, spaces: Record<string, string>]> = {
  ana: ["owner", {}],
  al: ["member", { alpha: "manager" }],
  bob: ["member", { alpha: "editor" }],
  vic: ["member", { alpha: "viewer" }],
  bea: ["member", { beta: "editor" }],
  dee: ["member", { alpha: "editor", beta: "editor" }],
  rita: ["member", { mgmt: "manager" }],
  gus: ["guest", { alpha: "editor" }],
  nia: ["member", {}],
};

/** The org, its spaces and people, straight in the store; and `made`, what each test starts from. */
async function org(make: Parameters<typeof start>[0], seen = ["alpha", "beta", "mgmt"]) {
  const rt = await start(make);
  const put = (collection: string, docs: Record<string, unknown>[]) =>
    rt.call("test.put", { collection, docs });
  await put("space", [
    ...["alpha", "beta", "mgmt"].map((id) => ({ _id: id, name: id, kind: "shared" })),
  ]);
  const member = (space: string, who: string, role: string) => ({
    _id: `${space}|${who}`,
    space,
    member: who,
    role,
  });
  await put("member", [
    ...Object.entries(PEOPLE).flatMap(([id, [role, spaces]]) => [
      member("*", `person:${id}`, role),
      ...Object.entries(spaces).map(([space, r]) => member(space, `person:${id}`, r)),
    ]),
    ...["alpha", "beta", "mgmt"].map((space) => member(space, "agent:north", "editor")),
  ]);
  const as = (actor: Actor | string) => ({
    actor: typeof actor === "string" ? person(actor) : actor,
  });
  const call = <R = Record<string, unknown>>(who: Actor | string, action: string, input: unknown) =>
    rt.call<R>(action, input as never, as(who));
  const { workflow } = await call<{ workflow: string }>("ana", "workflow.create", {
    in: "alpha",
    name: "Delivery",
    fields: [
      { name: "Epic", type: "card", required: true },
      { name: "Needs", type: "card", many: true },
    ],
  });
  await call("ana", "seen.set", { on: "workflow", id: workflow, in: seen });
  const card = async (who: Actor | string, title: string, more: Record<string, unknown> = {}) =>
    (await call<{ card: string }>(who, "card.create", { workflow, title, ...more })).card;
  const all = <T = Card>(who: Actor | string, collection = "card") =>
    call<T[]>(who, "test.read", { collection });
  const read = async (who: Actor | string, id: string) =>
    (await all(who)).find((c) => c._id === id);
  const titles = async (who: Actor | string) =>
    (await all(who)).map((c) => c.title).sort().join(" ");
  const links = (who: Actor | string, id: string) =>
    rt.query<Links>("card.links", { card: id }, as(who));
  return { rt, call, all, workflow, card, read, titles, links, as };
}

const denied = async (work: Promise<unknown>) => (await failure(work)).code;

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: each space has its own cards of a workflow they share, and who watches sees all`, async () => {
    const { rt, call, workflow, card, read, titles } = await org(make);
    try {
      const a = await card("bob", "A", { in: ["alpha"] });
      await card("bea", "B", { in: ["beta"] });
      const both = await card("dee", "AB", { in: ["beta", "alpha"] });
      assert.deepEqual((await read("ana", both))!.own, ["alpha", "beta"]);
      const each = async () =>
        Object.fromEntries(
          await Promise.all(Object.keys(PEOPLE).map(async (who) => [who, await titles(who)])),
        );
      const before = {
        ana: "A AB B",
        al: "A AB",
        bob: "A AB",
        vic: "A AB",
        bea: "AB B",
        dee: "A AB B",
        rita: "",
        gus: "A AB",
        nia: "",
      };
      assert.deepEqual(await each(), before);

      // Several spaces see it: a card says whose it is, and nobody makes one for a space not theirs.
      assert.match((await failure(card("bob", "X"))).message, /Several spaces see “Delivery”/);
      assert.equal(await denied(card("bob", "X", { in: ["beta"] })), "forbidden");
      assert.equal(await denied(card("bob", "X", { in: ["alpha", "beta"] })), "forbidden");
      assert.equal(await denied(card("vic", "X", { in: ["alpha"] })), "forbidden");
      assert.equal(await denied(card("ana", "X", { in: ["*"] })), "invalid");

      // Who may in every space that sees it sets it up: nobody from Alpha alone.
      const setUp = (who: string, input: Record<string, unknown>) =>
        call(who, "workflow.update", { workflow, ...input });
      for (const who of ["al", "bob", "dee", "rita"]) {
        assert.equal(await denied(setUp(who, { name: "Mine" })), "forbidden", who);
        assert.equal(await denied(call(who, "workflow.delete", { workflow })), "forbidden", who);
      }
      assert.match((await failure(setUp("bob", { name: "Mine" }))).message, /^Several spaces see/);
      assert.equal(await denied(setUp("ana", { watch: ["hr"] })), "invalid");

      // Management sees every card, those made before and after; none of them is its own.
      await setUp("ana", { watch: ["mgmt"] });
      await rt.idle();
      assert.equal(await titles("rita"), "A AB B");
      assert.deepEqual({ ...await each(), rita: "" }, before);
      const later = await card("bob", "C", { in: ["alpha"] });
      assert.deepEqual(
        [(await read("rita", later))!.in, (await read("rita", later))!.own],
        [["alpha", "mgmt"], ["alpha"]],
      );
      assert.equal((await read("ana", a))!.in.join(), "alpha,mgmt");
      // Bob's stays his to take away, and isn't Management's.
      assert.equal(await denied(call("rita", "card.delete", { card: later })), "forbidden");
      await call("rita", "card.update", { card: later, labels: ["seen"] });
      await call("bob", "card.delete", { card: later });
      // One they both have, neither alone takes away.
      assert.match(
        (await failure(call("bob", "card.delete", { card: both }))).message,
        /every space it's for/,
      );
      await setUp("ana", { watch: [] });
      await rt.idle();
      assert.deepEqual(await each(), before);
      assert.equal((await read("ana", a))!.in.join(), "alpha");
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a space that comes off a workflow finds its cards again once it's back`, async () => {
    const { rt, call, all, workflow, card, titles } = await org(make);
    try {
      const a = await card("bob", "A", { in: ["alpha"] });
      await card("bea", "B", { in: ["beta"] });
      const flow = async (who: string) => (await all<Workflow>(who, "workflow")).length;
      await call("al", "seen.set", { on: "workflow", id: workflow, in: ["beta", "mgmt"] });
      assert.deepEqual([await flow("bob"), await flow("bea"), await flow("ana")], [0, 1, 1]);
      // It's as good as not there for them, and nobody else got their card.
      assert.equal(await denied(call("bob", "card.update", { card: a, title: "Z" })), "not_found");
      assert.equal(
        await denied(call("bob", "card.move", { card: a, column: "doing" })),
        "not_found",
      );
      assert.equal(await titles("bea"), "B");
      assert.equal(await titles("ana"), "A B");
      await call("ana", "seen.set", { on: "workflow", id: workflow, in: ["alpha", "beta"] });
      await call("bob", "card.update", { card: a, title: "A2" });
      assert.equal(await titles("bob"), "A2");
      // Taking off a column moves every space's, those that came off too, unsaid to who can't see them.
      await call("ana", "seen.set", { on: "workflow", id: workflow, in: ["beta"] });
      const columns = [{ id: "todo", name: "To do" }, { id: "done", name: "Done" }];
      const refused = await failure(
        call("bea", "workflow.update", { workflow, columns, into: "done" }),
      );
      assert.match(refused.message, /“(B|A card you can't see)” needs “Epic”/);
      assert.ok(!refused.message.includes("A2"));
      await call("bea", "workflow.update", { workflow, columns, into: "todo" });
      await call("ana", "workflow.delete", { workflow });
      assert.equal(await titles("ana"), "");
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card that leaves a space loses an owner who's in none left, and says so`, async () => {
    const { rt, call, card, read } = await org(make);
    try {
      const both = await card("dee", "AB", { in: ["alpha", "beta"], assignee: "person:bob" });
      assert.match(
        (await failure(card("bob", "X", { in: ["alpha"], assignee: "person:bea" }))).message,
        /^bea isn't in this space/i,
      );
      assert.equal(
        await denied(call("bob", "seen.set", { on: "card", id: both, in: ["beta"] })),
        "forbidden",
      );
      await call("dee", "seen.set", { on: "card", id: both, in: ["alpha", "beta"] });
      assert.equal((await read("ana", both))!.assignee, "person:bob");
      await call("dee", "seen.set", { on: "card", id: both, in: ["beta"] });
      const now = (await read("ana", both))!;
      assert.deepEqual([now.in, now.own, now.assignee], [["beta"], ["beta"], undefined]);
      assert.equal(
        await denied(call("dee", "seen.set", { on: "card", id: both, in: ["*"] })),
        "forbidden",
      );
      assert.equal(
        await denied(call("ana", "seen.set", { on: "card", id: both, in: ["*"] })),
        "invalid",
      );
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a column has one order, whoever moves a card in it`, async () => {
    const { rt, call, all, card } = await org(make);
    try {
      const own = { alpha: { in: ["alpha"] }, beta: { in: ["beta"] } };
      const [a1, b1, a2, b2] = [
        await card("ana", "a1", own.alpha),
        await card("ana", "b1", own.beta),
        await card("ana", "a2", own.alpha),
        await card("ana", "b2", own.beta),
      ];
      const order = async (who: string) =>
        (await all(who)).sort((x, y) => x.order - y.order)
          .map((c) => c.title).join(" ");
      await call("bob", "card.move", { card: a2, before: a1 });
      assert.equal(await order("ana"), "a2 a1 b1 b2");
      await call("bea", "card.move", { card: b2, at: "top" });
      assert.equal(await order("ana"), "b2 a2 a1 b1");
      assert.equal(await order("bob"), "a2 a1");
      // No room between two: numbered again, those she can't see with them.
      for (let i = 0; i < 60; i++) {
        await call("bea", "card.move", { card: i % 2 ? b1 : b2, after: i % 2 ? b2 : b1 });
        await call("ana", "card.move", { card: i % 2 ? a1 : a2, after: b1 });
      }
      const now = (await all("ana")).map((c) => c.order);
      assert.equal(new Set(now).size, 4);
      assert.equal(
        (await failure(call("bob", "card.move", { card: a1, before: b1 }))).code,
        "invalid",
        "next to a card he can't see",
      );
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card points to others, and nobody learns of one they can't see`, async () => {
    const { rt, call, all: every, workflow, card, links, as, read } = await org(make);
    try {
      const secret = "Buy the competitor";
      const epic = await card("ana", "New checkout", { in: ["alpha", "beta", "mgmt"] });
      const hidden = await card("bea", secret, { in: ["beta"] });
      const a = await card("dee", "Payment form", {
        in: ["alpha"],
        fields: { epic, needs: [hidden] },
      });
      const shown = (all: Links, which: "to" | "from") =>
        all[which].map((link) => link.card?.title ?? "?").join(", ");
      // Each reader, of the card that points: what each of its links says.
      const SEES: Record<string, [Actor, string]> = {
        ana: [person("ana"), `New checkout, ${secret}`],
        "a member of both": [person("dee"), `New checkout, ${secret}`],
        "Alpha's admin": [person("al"), "New checkout, ?"],
        "a member of Alpha": [person("bob"), "New checkout, ?"],
        "a guest in Alpha": [person("gus"), "New checkout, ?"],
        "a member of Beta": [person("bea"), ""],
        "a member of no space": [person("nia"), ""],
        "North in Alpha": [north("dee", "alpha"), "New checkout, ?"],
        "North in Alpha, for who runs the org": [north("ana", "alpha"), "New checkout, ?"],
        "North in Beta": [north("dee", "beta"), ""],
        "North in an org channel": [north("ana", "*"), ""],
      };
      for (const [who, [actor, said]] of Object.entries(SEES)) {
        const all = await links(actor, a);
        assert.equal(shown(all, "to"), said, who);
        if (said.includes(secret)) continue;
        const text = JSON.stringify(all);
        assert.ok(!text.includes(secret) && !text.includes(hidden), `${who}: ${text}`);
        const many = JSON.stringify(
          await rt.query<Pointing>("card.pointing", { cards: [a, hidden] }, as(actor)),
        );
        assert.ok(!many.includes(secret) && !many.includes(hidden), `${who}: ${many}`);
        const found = await rt.query<LinkedCard[]>("card.find", { typed: "competitor" }, as(actor));
        assert.equal(found.length, who.includes("Beta") ? 1 : 0, `${who} finds`);
        // Nor are the rows theirs to read.
        assert.equal((await every(actor, "cardLink")).length, 0, who);
      }
      // The same rows, from the other end.
      assert.equal(shown(await links("bea", hidden), "from"), "?");
      const back = await links("dee", hidden);
      assert.deepEqual([shown(back, "from"), back.from[0].field], ["Payment form", "Needs"]);
      assert.equal((await links("bea", hidden)).from[0].field, undefined);

      // Bob changes the rest of the list: what he can't see stays, by its link; then goes.
      const needs = (await links("bob", a)).to.filter((link) => link.field === "needs");
      await call("bob", "card.update", { card: a, fields: { needs: [needs[0]._id, epic] } });
      assert.equal(shown(await links("dee", a), "to"), `New checkout, ${secret}, New checkout`);
      // One it points to already is kept, by either end's name.
      await call("bob", "card.update", { card: a, fields: { needs: [hidden] } });
      const fresh = await card("bob", "Fresh", { in: ["alpha"] });
      const theirs = await card("bea", "Beta's own", { in: ["beta"] });
      const refused = await failure(
        call("bob", "card.update", { card: fresh, fields: { needs: [theirs] } }),
      );
      assert.equal(refused.message, "One of those cards isn't there, or you can't see it.");
      assert.equal(
        refused.message,
        (await failure(call("bob", "card.update", { card: fresh, fields: { needs: ["nowhere"] } })))
          .message,
      );
      assert.match(
        (await failure(call("bob", "card.update", { card: fresh, fields: { needs: [fresh] } })))
          .message,
        /itself/,
      );
      // Needed: filled once it points to a card, which a card deleted since no longer is.
      const first = await failure(call("bob", "card.move", { card: fresh, column: "doing" }));
      assert.match(first.message, /“Fresh” needs “Epic” filled in/);
      const other = await card("bob", "Other", { in: ["alpha"] });
      await call("bob", "card.update", { card: fresh, fields: { epic: other } });
      await call("bob", "card.move", { card: fresh, column: "doing" });
      assert.equal((await read("bob", fresh))!.fields, undefined, "a link isn't on the card");
      await call("bob", "card.delete", { card: other });
      assert.deepEqual((await links("bob", fresh)).to, []);
      // A field that points to cards becomes nothing else while it does.
      await call("bob", "card.update", {
        card: fresh,
        fields: { needs: [await card("bob", "Z", { in: ["alpha"] })] },
      });
      const retype = await failure(call("ana", "workflow.update", {
        workflow,
        fields: [{ id: "epic", name: "Epic" }, { id: "needs", name: "Needs", type: "text" }],
      }));
      assert.match(retype.message, /“Needs” can't become text yet/);
    } finally {
      await rt.close();
    }
  });
}

test("an agent uses a workflow its space shares: that space's cards, and whose each is", async () => {
  const { rt, call, workflow, card } = await org(stores.memory);
  try {
    await call("ana", "workflow.update", { workflow, watch: ["mgmt"] });
    await rt.idle();
    await card("bea", "Beta's own", { in: ["beta"] });
    const epic = await card("ana", "New checkout", { in: ["alpha", "beta"] });
    const ask = async (
      who: string,
      at: { in?: string; thread?: string },
      tool: string,
      input = {},
    ) => {
      outputs.length = 0;
      const sent = await call<{ thread: string }>(who, "chat.send", {
        ...at,
        text: `@north tool ${tool} ${JSON.stringify(input)}`,
      });
      await rt.idle();
      at.thread = sent.thread;
      delete at.in;
      return outputs.at(-1) ?? "";
    };
    const at = { in: "alpha" } as { in?: string; thread?: string };
    assert.match(
      await ask("bob", at, "list_workflows"),
      /1 card \(Backlog 1\); seen by alpha and 2 more/,
    );
    const made = await ask("bob", at, "create_card", {
      title: "Payment form",
      fields: { Epic: "new checkout", Needs: ["New checkout"] },
    });
    assert.match(made, /^Created “Payment form” \[\w+\] in Backlog — on “Delivery”/);
    const read = await ask("bob", at, "read_workflow");
    assert.ok(!read.includes("Beta's own"), read);
    assert.match(
      read,
      /Payment form · unassigned · Epic: “New checkout” \[\w+\] \(Delivery, Backlog\)/,
    );
    assert.match(read, /New checkout · unassigned · of alpha and 1 more/);
    assert.match(
      await ask("bob", at, "read_workflow", { card: epic }),
      /Linked from:\n- “Payment form” \[\w+\] \(Delivery, Backlog\), as its (Needs|Epic)/,
    );
    assert.match(
      await ask("bob", at, "update_card", {
        card: "Payment form",
        fields: { Needs: "beta's own" },
      }),
      /^No card “beta's own”/,
    );
    // Its setup takes someone who may in every space: from Alpha, it says so.
    assert.match(
      await ask("bob", at, "update_workflow", { columns: [{ name: "QA" }] }),
      /only someone who may change things in each/,
    );
    const mgmt = { in: "mgmt" } as { in?: string; thread?: string };
    assert.match(await ask("rita", mgmt, "read_workflow"), /Beta's own · unassigned · of/);
  } finally {
    await rt.close();
  }
});
