/**
 * `POST /signin/password/change` `{ password, new }`: a person signed in
 * changes theirs (`password.change`, as them), and is signed in again: their
 * other sessions end.
 */
import { step } from "../../../lib/step.ts";

export default step("password.change", ["password", "new"], { signs: true, person: true });
