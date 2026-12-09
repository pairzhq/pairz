/**
 * Google's signing keys (the `googleKeys` port), fetched from Google and kept as long as its
 * Cache-Control says (see lib/keys.ts). Offline hosts replace it with their own
 * (`adapters: { googleKeys: { default: { keys } } }`).
 */
import { googleKeys } from "../../lib/keys.ts";

export default googleKeys();
