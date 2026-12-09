/**
 * `POST /signin/email/reset` `{ email, code, password }`: signed in. Off without the links (see
 * lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.reset", ["email", "code", "password"], { signs: true }));
