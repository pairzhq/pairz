/**
 * Email sign-in on the web, each step a route calling its Action as the
 * system, with who calls (`address`: the app's front's word for it, the
 * `caller` resource, else the socket's) for the limits:
 *
 * - `GET /signin/email`: it's here (`{ signUp, code? }`: whether people
 *   make accounts themselves, and sign in by a code), for the page to offer
 *   it;
 * - `POST /signin/email` `{ email, password }`: signed in;
 * - `POST /signin/email/sign-up` `{ email, password, name? }`: a code sent;
 * - `POST /signin/email/verify` `{ email, code }`: signed in;
 * - `POST /signin/email/forgot` `{ email }`: a code sent, if it's someone's;
 * - `POST /signin/email/reset` `{ email, code, password }`: signed in;
 * - `POST /signin/email/invitation` `{ token }`: the address a link is for;
 * - `POST /signin/email/accept` `{ token, password, name? }`: signed in;
 * - `POST /signin/email/code` `{ email }`: a code to sign in with, if it's
 *   someone's (or, with sign-up, anyone's), with `signInByCode`;
 * - `POST /signin/email/enter` `{ email, code, name? }`: signed in.
 *
 * Each step is its own file under email/; this one is `/signin/email`. Off
 * without the links: every route answers 404 (see lib/linked.ts).
 *
 * Steps that send mail say the host the page was served on (`host`), for
 * what's said there (`emailSignIn.hosts`). Signed in, a route sets the
 * session's cookie (identity's `signedIn`); refusals are said as
 * password sign-in's `step` says.
 */
import type { Route } from "../../../../runtime/mod.ts";
import { step } from "../../../password-sign-in/contract.ts";
import { linked } from "../../lib/linked.ts";
import { signInOf } from "../../lib/settings.ts";

/** What a route answers in JSON is someone's: never kept. */
const json = (value: unknown) =>
  new Response(JSON.stringify(value), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const signInStep = step("email.sign-in", ["email", "password"], { signs: true, host: true });

/**
 * `GET /signin/email` (it's here: whether people make accounts, and sign in
 * by a code), `POST` signs in.
 */
const signInRoute: Route = (request, ctx) => {
  if (request.method === "GET" || request.method === "HEAD") {
    const settings = signInOf({ resources: ctx.runtime.describe().resources });
    return json({
      signUp: settings.signUp !== false,
      ...(settings.signInByCode ? { code: true } : {}),
    });
  }
  return signInStep(request, ctx);
};

export default linked(signInRoute);
