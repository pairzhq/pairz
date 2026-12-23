/**
 * A space with several computers lists them, each opening as an item of its
 * tab: a link to its own address (`&item=<desk>`), opened in place. With one,
 * it's no link: it's worked on right under it.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import { ItemsOf } from "../../web-shell/contract.ts";
import type { Desk } from "../collections/desk.ts";
import { Desks } from "../lib/web/desks.tsx";

const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);
const at = "2026-12-22T10:00:00.000Z";
const SPACE = { _id: "s1", name: "Launch", kind: "shared", can: ["read", "write"] };

const desk = (id: string, name: string): Desk =>
  ({
    _id: id,
    computer: `c-${id}`,
    in: "s1",
    owner: "person:ana",
    folder: "/home/ana/launch",
    online: true,
    name,
    at,
  }) as unknown as Desk;

const items = {
  href: (item: string) => `/space/s1?tab=computer&item=${item}`,
  open() {},
  back() {},
};

const drawn = (desks: Desk[], opens: boolean) =>
  html(
    <ItemsOf value={items}>
      <Desks
        // deno-lint-ignore no-explicit-any
        space={SPACE as any}
        desks={desks}
        mine={[]}
        choose={() => {}}
        opens={opens}
        me="person:ana"
        call={() => Promise.resolve(undefined as never)}
      />
    </ItemsOf>,
  );

test("several computers: each a link to its own address, opened in place", () => {
  const out = drawn([desk("d1", "cloud-1"), desk("d2", "ana-mac")], true);
  assertStringIncludes(out, `href="/space/s1?tab=computer&amp;item=d1"`);
  assertStringIncludes(out, `href="/space/s1?tab=computer&amp;item=d2"`);
  assert(!out.includes("aria-pressed"), out);
});

test("one computer: no link, it's worked on under it", () => {
  const out = drawn([desk("d1", "cloud-1")], true);
  assertEquals(out.includes("item=d1"), false);
  assertStringIncludes(out, "cloud-1");
});
