/** A blocked phone's key: the number, and the phone's hash. */
export async function blockedKey(number: string, phone: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(phone));
  return `${number}:${
    [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("")
  }`;
}
