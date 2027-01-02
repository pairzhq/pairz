/**
 * A page of the app drawn as its browser does, on what the runtime reads, as someone: for tests
 * of what each person sees and can press.
 */
import { Window } from "happy-dom";
import { act } from "react";
import type { Actor, Runtime } from "../../../runtime/mod.ts";
import { queryOf } from "../../../hosts/web/host.tsx";
import { LazyView } from "../../../hosts/web/mod.ts";
import { session } from "../../../hosts/web/session.ts";
import { restand } from "../../web-shell/contract.ts";

/** Waits until nothing is loading, and the page says the same a few times over. */
export async function settled(): Promise<void> {
  for (let i = 0, same = 0, was = ""; i < 100 && same < 3; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    const now = document.body.innerHTML;
    same = now === was && !document.querySelector("[aria-busy=true], .pairz-loading")
      ? same + 1
      : 0;
    was = now;
  }
}

/** An address open in the app (or one View there, with its hints), as someone, until `run` is done with it. */
export async function at(
  rt: Runtime,
  who: string,
  address: string,
  run: () => void | Promise<void>,
  [kind, hints]: [string, Record<string, unknown>] = ["web.shell", {}],
  worked?: string,
) {
  const url = new URL(address, "https://app.test");
  const window = new Window({ url: url.href });
  Object.assign(window.HTMLElement.prototype, {
    showPopover() {},
    hidePopover() {},
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  const globals = {
    window,
    document: window.document,
    location: window.location,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: (then: () => void) => setTimeout(then, 0),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
  }
  const actor: Actor = { kind: "person", id: who };
  session.viewer = { name: who, kind: "person" };
  session.client = {
    observe: (kind: string, item: unknown, options: Record<string, unknown>) =>
      rt.observe(kind, item, { ...options, actor }),
  } as unknown as typeof session.client;
  // The page asks where its person stands once: this is a page of its own.
  await restand((action, input) => rt.call(action, input, { actor }) as never);
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  const query = queryOf(url.search) ?? {};
  // As the page says it: where they work is what the address says, else where they last were.
  const where = { path: url.pathname, query, space: query.in ?? worked ?? `personal:${who}` };
  try {
    await act(() => root.render(<LazyView kind={kind} item={where} hints={hints} />));
    await settled();
    await run();
  } finally {
    await act(() => root.unmount());
    delete session.client;
    delete session.viewer;
    await window.happyDOM.close();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

/** What an element says, but its faces' letters. */
export const said = (element: Element) => {
  const copy = element.cloneNode(true) as Element;
  for (const face of copy.querySelectorAll(".pairz-avatar")) face.remove();
  return copy.textContent?.trim() ?? "";
};
export const all = (selector: string) => [...document.querySelectorAll(selector)].map(said);

/** The control named so (its label, or what it says), or nothing. */
export const control = (
  name: string,
  selector = "button, a, input, select",
): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((one) =>
    (one.getAttribute("aria-label") ?? "") === name || one.textContent?.trim() === name ||
    one.closest("label")?.textContent?.trim().startsWith(name)
  );

/** Presses it, and waits for what it does. */
export async function click(name: string, selector?: string): Promise<void> {
  const one = control(name, selector);
  if (!one) throw new Error(`Nothing here is called "${name}": ${document.body.textContent}`);
  await act(() => one.click());
  await settled();
}

/** Says an element changed, as the browser does (`input`, `change`). */
export const fire = (on: Element, event: string): boolean =>
  on.dispatchEvent(new document.defaultView!.Event(event, { bubbles: true }));

/** All that's said on the page, or in a part of it, and read aloud: its text, and its controls' names. */
export const spoken = (part = "body"): string =>
  [
    document.querySelector(part)?.textContent ?? "",
    ...[...document.querySelectorAll(`${part} :is([aria-label], [title], [placeholder])`)].flatMap((
      one,
    ) => ["aria-label", "title", "placeholder"].map((name) => one.getAttribute(name) ?? "")),
  ].join("\n");
