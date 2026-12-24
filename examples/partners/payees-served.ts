/**
 * A stand-in for Stripe's Global Payouts, for the tests: recipients, the form they fill in, and
 * outbound payments, answered as its documentation says: JSON under `/v2`, an idempotency key that
 * answers what it made the first time (and tries again what failed), and one recipient's payout
 * methods only in its own context.
 */

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

export function payeesServed(key = "rk_test_payouts", from = "fa_1") {
  const accounts = new Map<string, Any>();
  const methods = new Map<string, Any[]>();
  const payments = new Map<string, Any>();
  const keys = new Map<string, { body: string; id: string }>();
  const asked: { method: string; path: string; body?: Any; idempotency?: string }[] = [];
  const state = {
    /** What's in the account it pays from (cents). */
    balance: 1_000_000,
    /** Answers with this once, in place of doing it: no answer at all, or after having done it. */
    next: undefined as undefined | "down" | "lost" | { code: string; status: number },
  };
  const no = (status: number, code: string) =>
    new Response(JSON.stringify({ error: { code, message: `Stripe says ${code}` } }), { status });
  const yes = (value: unknown) => new Response(JSON.stringify(value));

  const made = (path: string, body: Any): Any | Response => {
    if (path === "/v2/core/accounts") {
      const account = { id: `acct_${accounts.size + 1}`, ...body };
      accounts.set(account.id, account);
      return account;
    }
    if (path === "/v2/core/account_links") {
      return accounts.has(body.account)
        ? { url: `https://connect.stripe.test/${body.account}/${body.use_case.type}` }
        : no(404, "not_found");
    }
    if (path === "/v2/money_management/outbound_payments") {
      if (body.from.financial_account !== from) return no(404, "from_financial_account_not_found");
      const mine = methods.get(body.to.recipient) ?? [];
      if (!mine.some((m) => m.id === body.to.payout_method)) {
        return no(400, "payout_method_invalid");
      }
      if (body.amount.value > state.balance) return no(400, "insufficient_funds");
      state.balance -= body.amount.value;
      const payment = { id: `obp_${payments.size + 1}`, status: "processing", ...body };
      payments.set(payment.id, payment);
      return payment;
    }
    return no(404, "not_found");
  };

  return {
    accounts,
    payments,
    asked,
    state,
    /** The recipient fills in Stripe's form: a bank account of theirs. */
    fills(account: string, id = `usba_${account}`) {
      methods.set(account, [...methods.get(account) ?? [], {
        id,
        created: new Date().toISOString(),
        archived: false,
        usage_status: { payments: "eligible" },
      }]);
    },
    fetch: ((url: string, init: RequestInit) => {
      const { pathname: path, hostname } = new URL(url);
      const headers = init.headers as Record<string, string>;
      const body = init.body ? JSON.parse(String(init.body)) as Any : undefined;
      const idempotency = headers["idempotency-key"];
      asked.push({
        method: init.method!,
        path,
        ...(body ? { body } : {}),
        ...(idempotency ? { idempotency } : {}),
      });
      if (hostname !== "api.stripe.com") throw new Error(`asked ${hostname}`);
      if (headers.authorization !== `Bearer ${key}`) return Promise.resolve(no(401, "bad_key"));
      if (init.method === "GET") {
        if (path === "/v2/money_management/payout_methods") {
          return Promise.resolve(yes({ data: methods.get(headers["stripe-context"]) ?? [] }));
        }
        const id = path.split("/").at(-1)!;
        const found = accounts.get(id) ?? payments.get(id);
        return Promise.resolve(found ? yes(found) : no(404, "not_found"));
      }
      const next = state.next;
      state.next = undefined;
      if (next === "down") return Promise.reject(new Error("connection reset"));
      if (typeof next === "object") return Promise.resolve(no(next.status, next.code));
      const before = idempotency ? keys.get(path + idempotency) : undefined;
      if (before) {
        if (before.body !== init.body) return Promise.resolve(no(409, "idempotency_error"));
        return Promise.resolve(yes(accounts.get(before.id) ?? payments.get(before.id)));
      }
      const answer = made(path, body!);
      if (answer instanceof Response) return Promise.resolve(answer);
      if (idempotency) keys.set(path + idempotency, { body: String(init.body), id: answer.id });
      return next === "lost"
        ? Promise.reject(new Error("connection reset"))
        : Promise.resolve(yes(answer));
    }) as typeof fetch,
  };
}
