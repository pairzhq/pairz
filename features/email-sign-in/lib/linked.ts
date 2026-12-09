/**
 * Email sign-in is off without the links (where its links go, the secret its
 * codes are kept under): every one of its routes answers 404 then, so the
 * page offers no email sign-in.
 */
import { linksOf, type Route } from "../../../runtime/mod.ts";

/** The route, there only while the app has its links. */
export const linked = (route: Route): Route => (request, context) =>
  linksOf(context.runtime.describe().resources)
    ? route(request, context)
    : new Response("Not found", { status: 404 });
