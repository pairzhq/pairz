/**
 * A person an app's front signed in (`vouch`, `caller.signIn`) holds no
 * session of the directory's, and gets none in an org: a page goes to the
 * lobby, entering an org is refused, and no org's session cookie is set,
 * staff's emails included (a front's person is `front:<id>`, never one).
 */
import { assert, assertEquals } from "@std/assert";
import { vouch } from "pairz";
import { test } from "pairz/testing";
import { BASE, served } from "./orgs-served.ts";

const FRONT = "the-front-secret-0123456789";

test("orgs: a person a front signed in enters no org, and gets no session, staff's included", async () => {
  const app = await served({
    resources: {
      caller: { header: "cf-connecting-ip", front: FRONT, signIn: true },
      directory: { staff: ["sam@example.com", "sam"] },
    },
  });
  const { dir } = app;
  try {
    const { org } = await dir.call<{ org: string }>("org.create", { name: "Acme", by: "sam" });
    const signed = (path: string, init: RequestInit = {}) =>
      vouch(new Request(`${BASE}${path}`, init), { secret: FRONT, person: "sam" });
    const sessions = (response: Response) =>
      response.headers.getSetCookie().filter((cookie) => /^(?:__Host-)?(?:s_|org=)/.test(cookie));

    // A page: the lobby's, with no org entered.
    const page = await dir.fetch(
      await signed("/", { headers: { accept: "text/html", "sec-fetch-mode": "navigate" } }),
    );
    assertEquals(sessions(page), []);
    await page.body?.cancel();
    // Entering an org, by its id: refused.
    const entered = await dir.fetch(
      await signed("/orgs/enter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ org }),
      }),
    );
    assertEquals(entered.status, 403);
    assertEquals(sessions(entered), []);
    // The directory's own lists are a signed-in person's: not theirs.
    const listed = await dir.fetch(await signed("/orgs"));
    assertEquals(listed.status, 403);
    await listed.body?.cancel();
    // Staff's console (the directory's Actions, over its REST API): not theirs either.
    const console = await dir.fetch(
      await signed("/api/actions/org.list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    assert(console.status >= 400, String(console.status));
    await console.body?.cancel();
  } finally {
    await app.close();
  }
});
