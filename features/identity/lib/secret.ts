/** Secrets, as identity makes and keeps them: shown once when made, kept only as a hash. */

/** How long a session lasts from when it starts, or was last renewed (30 days). */
export const LASTS = 30 * 86_400_000;

/** A secret as it's kept: its SHA-256, hex. */
export async function hash(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A new secret: 32 random bytes, base64url, with a prefix saying what it is. */
export function secret(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `${prefix}_${
    btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  }`;
}
