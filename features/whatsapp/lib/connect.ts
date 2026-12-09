/**
 * Connecting a WhatsApp Business number to a space, by those who manage it,
 * with what Meta's dashboard gives: the number's phone number id, an access
 * token (a system user's, which doesn't expire) and the Meta app's secret.
 * The token is tried first (Meta says what the number is, or why not). The
 * webhook to set up in Meta's dashboard is then the number's own, with a
 * verify token made for it (`whatsapp.webhook` says them again).
 *
 * `whatsapp.credentials` replaces a number's token or secret (a new token,
 * a rotated secret). Neither is recorded: their input is credentials, which
 * go only into `whatsapp_secret`. Both are in actions/; this file has what
 * the number's Actions share.
 */
import { type Context, failure } from "../../../runtime/mod.ts";
import { type Graph, numberInfo } from "./graph.ts";
import { GRAPH } from "./settings.ts";
import { must } from "../../access/spaces/contract.ts";

/** Throws unless the caller manages `space`. */
export async function mustManage(ctx: Context, space: string, what: string) {
  await must(ctx, "manage", space, `Only those who manage this space ${what}.`);
}

/** What Meta says the number is, with this token: or why it can't. */
export async function checked(ctx: Context, phoneId: string, token: string) {
  const graph: Graph = { base: GRAPH, phoneId, token, fetch: ctx.fetch };
  try {
    return await numberInfo(graph);
  } catch (error) {
    throw failure(
      "invalid",
      `Meta didn't accept that phone number id and token. ${(error as Error).message}`,
    );
  }
}

/** A verify token: random, URL-safe. */
export const verifyToken = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** No such number, to whoever asks. */
export const notHere = () =>
  Object.assign(new Error("No such number here."), { code: "not_found" });
