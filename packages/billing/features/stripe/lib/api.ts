/**
 * Calling Stripe: its REST API over `fetch`, with no package to carry, on one
 * API version. Parameters go form-encoded, nested as `a[b][0]=c` (`stripeCall`); its newer
 * addresses, under `/v2`, take JSON (`stripeJson`).
 */
export const API_VERSION = "2026-10-28.endive";
const BASE = "https://api.stripe.com";

type Params = Record<string, unknown>;

/** `{ a: { b: [1] } }` as `a[b][0]=1`; what's undefined is left out. */
export function encode(params: Params, prefix = ""): [string, string][] {
  return Object.entries(params).flatMap(([key, value]): [string, string][] => {
    if (value === undefined || value === null) return [];
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      return value.flatMap((item, i) =>
        typeof item === "object"
          ? encode(item as Params, `${name}[${i}]`)
          : [[`${name}[${i}]`, String(item)] as [string, string]]
      );
    }
    return typeof value === "object"
      ? encode(value as Params, name)
      : [[name, String(value)] as [string, string]];
  });
}

export async function stripeCall<R = Record<string, unknown>>(
  options: { key: string; fetch: typeof fetch; idempotency?: string },
  method: "GET" | "POST",
  path: string,
  params: Params = {},
): Promise<R> {
  const form = new URLSearchParams(encode(params)).toString();
  return await asked(options, method, path, form, "application/x-www-form-urlencoded", form);
}

/** The same, of an address under `/v2`; `context` acts on one of the account's own accounts. */
export async function stripeJson<R = Record<string, unknown>>(
  options: { key: string; fetch: typeof fetch; idempotency?: string; context?: string },
  method: "GET" | "POST",
  path: string,
  params: Params = {},
): Promise<R> {
  const query = new URLSearchParams(encode(params)).toString();
  return await asked(options, method, path, query, "application/json", JSON.stringify(params));
}

/** One request: a GET's parameters in its address (`query`), a POST's in its body. */
async function asked<R>(
  options: { key: string; fetch: typeof fetch; idempotency?: string; context?: string },
  method: "GET" | "POST",
  path: string,
  query: string,
  type: string,
  body: string,
): Promise<R> {
  const url = method === "GET" && query ? `${BASE}${path}?${query}` : `${BASE}${path}`;
  const response = await options.fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${options.key}`,
      "stripe-version": API_VERSION,
      ...(method === "POST" ? { "content-type": type } : {}),
      ...(options.idempotency ? { "idempotency-key": options.idempotency } : {}),
      ...(options.context ? { "stripe-context": options.context } : {}),
    },
    ...(method === "POST" ? { body } : {}),
  });
  const answer = await response.json().catch(() => ({})) as {
    error?: { message?: string; code?: string; type?: string };
  };
  if (!response.ok) {
    throw Object.assign(
      new Error(answer.error?.message ?? `Stripe answered ${response.status}.`),
      { code: answer.error?.code ?? "stripe", status: response.status },
    );
  }
  return answer as R;
}
