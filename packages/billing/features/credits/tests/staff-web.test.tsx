/**
 * Recording a refund by hand, as staff do it: it says which payment it's of, and goes back in the
 * money that was paid in, so the partner's share goes back with it; or, said so, of none kept here.
 */
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Window } from "happy-dom";
import { act } from "react";
import { test } from "pairz/testing";
import type { BillingState, PaymentRow } from "../lib/web/numbers.ts";
import { StaffPanel } from "../lib/web/staff.tsx";

const paid = (more: Partial<PaymentRow>): PaymentRow => ({
  _id: "stripe:in_1",
  channel: "stripe",
  ref: "in_1",
  amount: 100,
  currency: "brl",
  rate: 0.2,
  purpose: "credits",
  credits: 20,
  at: "2026-11-03T12:00:00Z",
  ...more,
});

/** Staff's part of the org's Billing on a page of its own, and what it calls. */
async function panel(
  payments: PaymentRow[],
  run: (calls: [string, unknown][]) => Promise<void>,
) {
  const window = new Window({ url: "https://app.test/billing" });
  const globals = {
    window,
    document: window.document,
    location: window.location,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const was = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  const calls: [string, unknown][] = [];
  const call = (action: string, input?: unknown) => {
    if (action !== "org.people") calls.push([action, input]);
    return Promise.resolve({ people: [] } as never);
  };
  const state = { on: true, runs: true, staff: true, ok: true, payments } as BillingState;
  try {
    await act(async () =>
      root.render(<StaffPanel state={state} call={call} onChanged={() => Promise.resolve()} />)
    );
    await run(calls);
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
    for (const key of Object.keys(globals)) {
      if (was[key as "window"]) Object.defineProperty(globalThis, key, was[key as "window"]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

const field = (label: string) => {
  const found = [...document.querySelectorAll("dialog[open] label")]
    .find((one) => one.textContent?.startsWith(label));
  return found && document.getElementById(found.getAttribute("for")!) as HTMLInputElement | null;
};
const fill = async (label: string, value: string) => {
  const input = field(label);
  assert(input, `no field "${label}"`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
    const event = input.tagName === "SELECT" ? "change" : "input";
    const { Event } = window as unknown as { Event: typeof globalThis.Event };
    input.dispatchEvent(new Event(event, { bubbles: true }));
  });
};
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((one) => one.textContent === words)!;
const press = (words: string) => act(async () => button(words).click());

test("a refund by hand names its payment, in the money it was paid in", () =>
  panel([paid({}), paid({ _id: "manual:back", amount: -5 })], async (calls) => {
    await press("Record a payment");
    assertFalse(field("Which payment"), "only a refund is of one");
    await fill("What for", "refund");
    await fill("Reference", "back-1");
    await fill("Amount refunded", "50");
    assertEquals(field("Which payment")!.querySelectorAll("option").length, 3, "not the refund");
    assert(button("Record the refund").disabled, "it says which first");
    await fill("Which payment", "stripe:in_1");
    assertFalse(field("Currency") || field("USD per unit"), "it's the payment's");
    await fill("Credits to take back", "10");
    await press("Record the refund");
    assertEquals(calls, [["billing.pay", {
      ref: "back-1",
      amount: -50,
      currency: "brl",
      purpose: "refund",
      of: "stripe:in_1",
      credits: -10,
      rate: 0.2,
    }]]);
  }));

test("a refund of a payment that isn't kept here says so, or needs nothing said where none is", () =>
  panel([paid({})], async (calls) => {
    await press("Record a payment");
    await fill("What for", "refund");
    await fill("Reference", "back-2");
    await fill("Amount refunded", "5");
    await fill("Which payment", "none");
    await press("Record the refund");
    const back = { ref: "back-2", amount: -5, currency: "usd", purpose: "refund" };
    assertEquals(calls, [["billing.pay", back]]);
  }).then(() =>
    panel([], async () => {
      await press("Record a payment");
      await fill("What for", "refund");
      await fill("Reference", "back-3");
      await fill("Amount refunded", "5");
      assertFalse(field("Which payment"));
      assertFalse(button("Record the refund").disabled);
    })
  ));
