/**
 * Who a message goes to, as the composer shows it: beside `@`, whoever answers here by default, or
 * no agent. The list it opens has the agents, the people here, and "No agent", for this message.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { page as dom } from "../../../hosts/web/tests/page.ts";
import { test } from "../../../testing/mod.ts";
import { Composer } from "../lib/web/composer.tsx";

const composer = (more: Record<string, unknown>) => (
  <Composer
    attach={() => Promise.resolve({ id: "f1" })}
    send={() => Promise.resolve()}
    agents={[{ id: "maya", name: "Maya" }]}
    people={[{ id: "bob-nunez", name: "Bob Núñez", person: true }]}
    usual={["maya"]}
    {...more}
  />
);
const html = (more: Record<string, unknown>) =>
  renderToStaticMarkup(composer(more)).replace(/<style[\s\S]*?<\/style>/g, "");

test("it goes to whoever answers by default, or to no agent, and whom it names", () => {
  const usual = html({});
  assertStringIncludes(usual, "Goes to Maya");
  assert(!usual.includes("chat-to-nobody"));
  // A button of its own for no agent isn't there: the list has it.
  assert(!usual.includes("chat-to-off"));
  const none = html({ usual: [] });
  assertStringIncludes(none, "chat-to-nobody");
  assertStringIncludes(none, "No agent answers this: tap to choose one");
  assertStringIncludes(none, 'placeholder="No agent will answer this: @name asks one"');
  assert(!none.includes("Goes to"));
  assertStringIncludes(html({ usual: [], initial: "@maya what now?" }), "Goes to Maya");
  const person = html({ initial: "@bob-nunez see this" });
  assertStringIncludes(person, "Goes to Bob Núñez");
  assert(!person.includes("Goes to Maya"));
});

test("the list: agents, people, then no agent, which sends this message to nobody", () =>
  dom(async (render) => {
    const { matchMedia, MouseEvent, Event, HTMLElement, HTMLTextAreaElement } = window;
    Object.assign(globalThis, {
      matchMedia: matchMedia.bind(window),
      requestAnimationFrame: (run: () => void) => run(),
      innerWidth: 1000,
      innerHeight: 800,
    });
    // What the page has and this one doesn't: the list's popover.
    Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
    const sent: unknown[][] = [];
    await render(composer({
      where: "Launch",
      send: (...said: unknown[]) => Promise.resolve(void sent.push(said)),
    }));
    const at = <E extends globalThis.HTMLElement>(css: string) => document.querySelector<E>(css);
    const options = () =>
      [...document.querySelectorAll<HTMLElement>('[role="option"]')].map((o) => o.textContent);
    const open = () => act(() => at("button.chat-to")!.click());
    const pick = async (nth: number) => {
      const option = document.querySelectorAll<HTMLElement>('[role="option"]')[nth];
      await act(() => {
        option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        option.click();
      });
    };
    const box = () => at<HTMLTextAreaElement>("textarea")!;
    const type = (text: string) =>
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
        set.call(box(), text);
        box().selectionStart = box().selectionEnd = text.length;
        box().dispatchEvent(new Event("input", { bubbles: true }));
      });
    const submit = () =>
      act(async () => {
        at("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        await Promise.resolve();
      });
    await open();
    // Each with the letter of their face.
    assertEquals(options(), [
      "MMaya @maya",
      "BBob Núñez @bob-nunez",
      "No agentEveryone here can read it, and no agent answers",
    ]);
    assertStringIncludes(document.body.innerHTML, "Agents and people in Launch");
    // No agent, for this message.
    await pick(2);
    assertEquals([box().value, !!at(".chat-to-nobody")], ["", true]);
    await type("thinking aloud");
    await submit();
    assertEquals(sent.at(-1), ["thinking aloud", [], { to: [] }]);
    // The next one goes to Maya again.
    assert(!at(".chat-to-nobody"));
    await type("and you?");
    await submit();
    assertEquals(sent.at(-1), ["and you?", [], {}]);
    // Bob, picked.
    await open();
    await pick(1);
    assertEquals(box().value, "@bob-nunez ");
    assertStringIncludes(at("button.chat-to")!.getAttribute("aria-label")!, "Goes to Bob Núñez");
    // Someone named, then no agent: only the agents' names go.
    await type("@maya @bob-nunez hi @");
    await pick(2);
    assertEquals(box().value, "@bob-nunez hi ");
  }));
