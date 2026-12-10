/**
 * Gift codes (see collections/creditCode.ts): made, kept only as a hash, and
 * shown to staff without the code itself.
 */
import type { CreditCode } from "../collections/creditCode.ts";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 130 random bits, as people can read and type them. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(26));
  const chars = [...bytes].map((byte) => ALPHABET[byte % 32]).join("");
  return `GIFT-${chars.match(/.{1,5}/g)!.join("-")}`;
}

/** How it's kept: typed in any case, with or without its dashes. */
export async function hashOf(code: string): Promise<string> {
  const plain = code.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const shown = (doc: CreditCode) => ({
  id: doc._id,
  // Enough to tell them apart: it can't be claimed with this.
  short: doc._id.slice(0, 8),
  amount: doc.amount,
  ...(doc.expires ? { expires: doc.expires } : {}),
  ...(doc.until ? { until: doc.until } : {}),
  ...(doc.note ? { note: doc.note } : {}),
  by: doc.by,
  at: doc.at,
  ...(doc.org ? { org: doc.org, person: doc.person, claimed: doc.claimed } : {}),
  ...(doc.revoked ? { revoked: doc.revoked } : {}),
});
