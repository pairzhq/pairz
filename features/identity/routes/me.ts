/** `GET /me`: the person signed in, as a sign-in verified them (their name and email). */
import type { Route } from "../../../runtime/mod.ts";
import { json } from "../lib/json.ts";

const me: Route = async (request, { runtime, actor }) => {
  if (request.method !== "GET") return json({ error: "Only GET" }, 405);
  if (actor.kind !== "person") return json({ error: "Not signed in" }, 401);
  const profile = await runtime.query<{ name?: string; email?: string } | null>(
    "person.profile",
    { person: actor.id },
  ).catch(() => null);
  return json({
    person: actor.id,
    ...(profile?.name ? { name: profile.name } : {}),
    ...(profile?.email ? { email: profile.email } : {}),
  });
};

export default me;
