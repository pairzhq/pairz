/**
 * On the web: which integrations an agent may use, on its page (all, those it
 * lists, none; changed by who may); what it asks to do with one, on its card;
 * and what the person lets it do without asking, with the way back.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ViewContext } from "../../../runtime/mod.ts";
import { page } from "../../../hosts/web/tests/page.ts";
import { setWords } from "../../../hosts/web/words.ts";
import { mcpClient as ptBR } from "../../../hosts/web/pt-br/mcpClient.ts";
import { englishLeft, pseudoWords } from "../../../testing/words.ts";
import type { Agent, Approval } from "../../chat/contract.ts";
import type { McpAllowed } from "../contract.ts";
import { agentView } from "../lib/web/agent-apps.tsx";
import { Allowed } from "../lib/web/allowed.tsx";
import { askView } from "../lib/web/ask.tsx";
import { test } from "../../../testing/mod.ts";

const row = (server: string, name: string) => ({ server, name, url: "", in: "s1", mode: "none" });
const here = { integrations: [row("i1", "linear"), row("i2", "mail")], connections: [] };

/** An agent's panel as its page draws it, over a fixed `mcp.here`. */
const panel = (agent: Partial<Agent>, save?: (ids: string[] | null) => Promise<unknown>) =>
  agentView({ _id: "maya" }, {
    // Answered a moment later, as a server does: within `settle`.
    call: () => new Promise((done) => setTimeout(() => done(here), 0)),
    hints: { agent: { in: "s1", ...agent }, edits: !!save, save },
  } as unknown as ViewContext<ReactNode>);

const text = () => document.querySelector("section")?.textContent ?? "";
/** Lets what's asked for (and kept) come back, and show. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 5)));
const click = async (what: HTMLElement) => {
  await act(() => what.click());
  await settle();
};
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label);
const box = (label: string) =>
  [...document.querySelectorAll("label")].find((l) => l.textContent === label)!
    .querySelector("input")!;

test("which integrations an agent may use: all, those it lists, or none", () =>
  page(async (render) => {
    await render(panel({}));
    await settle();
    assertStringIncludes(text(), "All those the person it works for has connected");
    assertEquals(button("Change"), undefined, "only who may change the agent");
    await render(null);
    // One it lists that isn't here (someone's own, elsewhere) is counted.
    await render(panel({ integrations: ["i2", "gone"] }));
    await settle();
    assertStringIncludes(text(), "mail");
    assert(!text().includes("linear"));
    assertStringIncludes(text(), "And 1 you don't see.");
    await render(null);
    await render(panel({ integrations: [] }));
    await settle();
    assertStringIncludes(text(), "None: it uses no integration.");
  }));

test("changing them: a box each, what isn't seen kept; back to all; one from outside has no all", () =>
  page(async (render) => {
    const saved: (string[] | null)[] = [];
    const save = (ids: string[] | null) => Promise.resolve(saved.push(ids));
    await render(panel({ integrations: ["i2", "gone"] }, save));
    await settle();
    await click(button("Change")!);
    await click(box("linear"));
    await click(box("mail"));
    await click(button("Save")!);
    await click(button("Change")!);
    await click(box("All those the person it works for has connected"));
    await click(button("Save")!);
    assertEquals(saved, [["gone", "i1"], null]);
    await render(null);
    await render(panel({ outside: true }, save));
    await settle();
    assertStringIncludes(text(), "None: it uses no integration.");
    assertStringIncludes(text(), "This agent came from outside");
    await click(button("Change")!);
    assert(!text().includes("All those"));
  }));

const asked = {
  _id: "a1",
  agent: "maya",
  work: "app",
  tool: "create_issue",
  name: "linear",
  preview: '{\n  "title": "A bug"\n}',
  at: "2026-12-01T09:00:00Z",
} as unknown as Approval;
const askCard = () =>
  renderToStaticMarkup(
    askView(
      asked,
      { hints: { agent: "Maya", aside: true } } as unknown as ViewContext<ReactNode>,
    ),
  );
const allowed: McpAllowed[] = (["always", "thread", "origin"] as const).map((kind, i) => ({
  grant: `g${i}`,
  tool: "create_issue",
  agent: "maya",
  name: "Maya",
  for: kind,
  at: "2026-12-01T09:00:00Z",
}));

test("what it asks, and what's let without asking, taken back one by one", () =>
  page(async (render) => {
    const plain = askCard().replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, "");
    assertStringIncludes(plain, "Maya wants to use create_issue in linear");
    assertStringIncludes(plain, "A bug");
    const calls: unknown[] = [];
    const call = (action: string, input?: unknown) =>
      Promise.resolve(void calls.push([action, input]) as never);
    const reload = () => Promise.resolve(calls.push("reload"));
    await render(<Allowed allowed={[]} call={call} reload={reload} />);
    assertEquals(document.querySelector("li"), null);
    await render(<Allowed allowed={allowed} call={call} reload={reload} />);
    assertEquals(document.querySelectorAll("li").length, 3);
    await click(document.querySelectorAll<HTMLButtonElement>("li button")[1]);
    assertEquals(calls, [["chat.forgetGrant", { grant: "g1" }], "reload"]);
  }));

test("in the app's words, no English of its own; in Portuguese, all of it said", () => {
  const all = () =>
    askCard() + renderToStaticMarkup(
      <Allowed
        allowed={allowed}
        call={() => Promise.resolve({} as never)}
        reload={() => Promise.resolve()}
      />,
    );
  const restore = setWords(pseudoWords("mcpClient"));
  try {
    assertEquals(englishLeft(all(), "mcpClient"), []);
  } finally {
    restore();
  }
  const back = setWords(ptBR);
  try {
    assertStringIncludes(all().replace(/<[^>]+>/g, ""), "Maya quer usar create_issue em linear");
    assertStringIncludes(all(), "O que você deixa os agentes fazerem sem perguntar");
  } finally {
    back();
  }
});
