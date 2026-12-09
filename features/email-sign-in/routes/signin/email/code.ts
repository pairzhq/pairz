/**
 * `POST /signin/email/code` `{ email }`: a code to sign in with, if it's someone's (or, with
 * sign-up, anyone's), with `signInByCode`. Off without the links (see lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.code", ["email"], { host: true }));
