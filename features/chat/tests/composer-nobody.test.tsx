/**
 * People talk without an agent (Compass M1.2), as the composer shows it: beside who a message
 * goes to, "No agent" takes the next one from the agents; where people talk (`peopleOnly`), what
 * names no agent says "No agent", and naming one goes to it.
 */
import { assert, assertStringIncludes } from "@std/assert";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import { Composer } from "../lib/web/composer.tsx";

const html = (more: Record<string, unknown>) =>
  renderToStaticMarkup(
    <Composer
      attach={() => Promise.resolve({ id: "f1" })}
      send={() => Promise.resolve()}
      agents={[{ id: "maya", name: "Maya" }]}
      usual={["maya"]}
      {...more}
    />,
  ).replace(/<style[\s\S]*?<\/style>/g, "");

test("where agents answer: it goes to Maya, and 'No agent' is a tap away", () => {
  const markup = html({});
  assertStringIncludes(markup, "Goes to Maya");
  assertStringIncludes(markup, "No agent: send this to the people here");
  assert(!markup.includes("chat-to-nobody"));
});

test("where people talk: 'No agent', no Maya; naming her goes to her", () => {
  const markup = html({ peopleOnly: true });
  assertStringIncludes(markup, "chat-to-nobody");
  assertStringIncludes(markup, "People talk here: no agent answers unless you @name one");
  assert(!markup.includes("Goes to Maya"));
  const named = html({ peopleOnly: true, initial: "@maya what now?" });
  assertStringIncludes(named, "Goes to Maya");
  assert(!named.includes("chat-to-nobody"));
});
