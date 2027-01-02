/**
 * Staff's console as they use it: each tab waits for its list, says why one couldn't be read and
 * asks again, says there's none, and draws what there is; and what a dialog asks for is refused in
 * it, in words, then done, and the list asked for again.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";
import { test } from "pairz/testing";
import { GiftCodes } from "../features/directory/lib/web/console-codes.tsx";
import { Partners } from "../features/directory/lib/web/console-partners.tsx";
import { Payouts } from "../features/directory/lib/web/console-payouts.tsx";
import { Plugins } from "../features/directory/lib/web/console-plugins.tsx";

const at = "2026-10-30T09:00:00.000Z";
const window = new Window({ url: "https://app.test/console" });
const page = {
  window,
  document: window.document,
  location: window.location,
  IS_REACT_ACT_ENVIRONMENT: true,
};

type Answer = (action: string, input: Record<string, unknown>) => unknown;

/** What the directory was asked, and how it answers now (its client keeps the first `fetch`). */
let asked: string[] = [];
let answer: Answer = () => ({});
const fetch = async (url: string | URL | Request, init?: RequestInit) => {
  if (url === "/orgs") return new Response(null, { status: 404 });
  const action = new URL(String(url)).pathname.split("/").at(-1)!;
  asked.push(action);
  try {
    return Response.json(await answer(action, JSON.parse(String(init?.body ?? "{}"))));
  } catch (e) {
    return Response.json({ error: { code: "invalid", message: (e as Error).message } }, {
      status: 400,
    });
  }
};

/** A tab on a page of its own, over what the directory answers (a refusal thrown). */
async function tab(node: ReactNode, answers: Answer, run: () => Promise<void>) {
  const globals = { ...page, fetch };
  const was = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  [asked, answer] = [[], answers];
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  try {
    await act(() => root.render(node));
    await settled();
    await run();
  } finally {
    await act(() => root.unmount());
    document.body.replaceChildren();
    for (const key of Object.keys(globals)) {
      if (was[key as "window"]) Object.defineProperty(globalThis, key, was[key as "window"]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

const settled = () => act(() => new Promise<void>((done) => setTimeout(done, 20)));
const html = () => document.body.innerHTML;
const press = async (words: string) => {
  // In the dialog that's open, if one is.
  const on = document.querySelector("dialog[open]") ?? document;
  const button = [...on.querySelectorAll("button")].find((b) => b.textContent === words);
  assert(button, `no button "${words}"`);
  await act(async () => button.click());
  await settled();
};
/** Fills the open dialog's fields, in their order. */
const type = async (...words: string[]) => {
  const fields = document.querySelectorAll<HTMLInputElement>(
    "dialog[open] input, dialog[open] select",
  );
  for (const [i, value] of words.entries()) {
    const field = fields[i];
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(
        field,
        value,
      );
      const event = field.tagName === "SELECT" ? "change" : "input";
      field.dispatchEvent(new page.window.Event(event, { bubbles: true }) as unknown as Event);
    });
  }
};

/** Answers each Action in turn; the last goes on. */
const inTurn = (answers: Record<string, unknown[]>): Answer => (action) => {
  const those = answers[action] ?? [{}];
  const next = those.length > 1 ? those.shift() : those[0];
  if (next instanceof Error) throw next;
  return next;
};

test("approved plugins: read again after a failure, none yet, approved after a refusal, taken back", () =>
  tab(
    <Plugins ready />,
    inTurn({
      "pluginVersion.list": [new Error("Down"), { versions: [] }, {
        versions: [{ plugin: "reviews", version: "1.0.0", hash: "ab", by: "sam", at }],
      }],
      "pluginVersion.approve": [new Error("Not that one"), {}],
      "pluginVersion.withdraw": [new Error("Not now"), {}],
    }),
    async () => {
      assertStringIncludes(html(), "Down");
      await press("Try again");
      assertStringIncludes(html(), "No versions approved yet");
      await press("Approve a version");
      await type("reviews", "1.0.0", "ab");
      await press("Approve");
      assertStringIncludes(html(), "Not that one");
      await press("Approve");
      assert(!html().includes("Not that one"));
      assertStringIncludes(html(), "reviews 1.0.0");
      await press("Take back");
      await press("Take back");
      assertStringIncludes(html(), "Not now");
      await press("Take back");
      assert(!html().includes("Not now"));
      assertEquals(asked.filter((a) => a === "pluginVersion.list").length, 4);
    },
  ));

test("partners: made, changed and ended from the list, which is asked for again", () => {
  const partner = {
    partner: "lee",
    org: "acme",
    title: "Lee",
    plugins: [],
    terms: { percent: 5 },
    brought: 0,
    by: "sam",
    at,
  };
  return tab(
    <Partners
      ready
      orgs={[{
        id: "acme",
        name: "Acme",
        kind: "team",
        by: "ana",
        at,
        members: 1,
        placement: { schema: "x" },
      }]}
    />,
    inTurn({
      "partner.list": [{ partners: [], terms: { percent: 5 } }, { partners: [partner] }],
      "partner.end": [new Error("Not now"), {}],
    }),
    async () => {
      assertStringIncludes(html(), "No partners");
      await press("New partner");
      await type("acme", "lee", "Lee");
      await press("Make the partner");
      assertStringIncludes(html(), "https://app.test/join/lee");
      await press("Change");
      await press("Save");
      await press("End the link");
      await press("End the link");
      assertStringIncludes(html(), "Not now");
      await press("End the link");
      assertEquals(asked, [
        "partner.list",
        "partner.create",
        "partner.list",
        "partner.change",
        "partner.list",
        "partner.end",
        "partner.end",
        "partner.list",
      ]);
    },
  );
});

test("gift codes: made, shown just once, and taken back", () =>
  tab(
    <GiftCodes ready orgs={[]} />,
    inTurn({
      "code.list": [{ codes: [] }, { codes: [{ id: "c1", short: "GI", amount: 25, at }] }],
      "code.create": [new Error("Too much"), { code: "GIFT-1234" }],
    }),
    async () => {
      await press("New gift code");
      await type("25");
      await press("Make a $25 code");
      assertStringIncludes(html(), "Too much");
      await press("Make a $25 code");
      assertStringIncludes(html(), "GIFT-1234");
      await press("Done, I've kept it");
      await press("Take back");
      await press("Take it back");
      assertEquals(asked.at(-2), "code.revoke");
    },
  ));

test("payouts: amounts that changed are asked for again and shown, then approved", () => {
  const month = (pays: number) => ({
    on: true,
    month: "2026-12",
    hold: 14,
    partners: [{
      partner: "lee",
      title: "Lee",
      held: 0,
      paid: 0,
      paying: 1,
      pending: pays,
      pays,
      can: true,
    }],
    payouts: [{
      partner: "lee",
      month: "2026-11",
      amount: 7,
      state: "approved",
      byHand: true,
      by: "sam",
      at,
    }],
  });
  return tab(
    <Payouts ready />,
    inTurn({
      "payout.list": [month(20), month(25)],
      "payout.approve": [new Error("They changed"), {}],
      "payout.check": [new Error("No answer"), {}],
    }),
    async () => {
      await press("Approve $20");
      await press("Pay $20");
      assertStringIncludes(html(), "They changed");
      await press("Pay $25");
      await press("Check now");
      assertStringIncludes(html(), "No answer");
      await press("Try again");
      assert(!html().includes("No answer"));
      assertEquals(asked.filter((a) => a === "payout.approve").length, 2);
    },
  );
});
