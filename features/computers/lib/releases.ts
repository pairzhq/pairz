/**
 * Where the computer program's releases are, and what the `downloads`
 * resource says of one (see lib/downloads.ts, which makes it). Nothing here
 * loads Node's built-ins: the feature's Actions and its contract read it.
 */
import type { Manifest } from "./program/release.ts";
import { VERSION } from "./program/version.ts";

/** Where Pairz's releases are: each one's computer program, at `v<version>/`. */
export const RELEASES = "https://github.com/pairzhq/pairz/releases/download/";

/** This Pairz's release of the computer program (the default `computerDownloads`). */
export const releaseOf = (version = VERSION): string => `${RELEASES}v${version}/`;

/**
 * What the resource says: where the release is (absolute, or on the app's
 * origin), and what's in it. The feature's Actions read it by type alone, so
 * they never load `computerDownloads`' own code (its Node built-ins).
 */
export type Downloads = { base: string; manifest: Manifest };
