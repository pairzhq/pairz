/**
 * What the sign-in page posts to a sign-in route (`/signin/password`,
 * `/signin/dev`, `/signin/email…`), and what it makes of the answer: the
 * JSON it sends, the JSON it gets back, a refusal thrown with the route's
 * words and code (`unverified`, `too_many`…), and `offline` when nothing
 * answered. Here, with no React, so the page and `testClient` (from
 * `pairz/testing`) post alike.
 */

/** What signing in answers: who, and (with many orgs) the org they land in. */
export type SignedIn = { person: string; org?: { name: string; kind: "personal" | "team" } };

/**
 * A sign-in route asked: what it answers, or its refusal thrown (`offline`:
 * no answer at all). `send` is the page's `fetch` unless said.
 */
export async function post<T>(
  path: string,
  body: unknown,
  send: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<T> {
  const response = await send(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
  if (!response) throw Object.assign(new Error("offline"), { code: "offline" });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(answer.error ?? response.statusText), { code: answer.code });
  }
  return answer as T;
}
