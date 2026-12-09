/**
 * `POST /signin/email/enter` `{ email, code, name? }`: signed in. Off without the links (see
 * lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.enter", ["email", "code", "name"], { signs: true }));
