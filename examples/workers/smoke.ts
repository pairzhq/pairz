/**
 * The Workers smoke: this example under `wrangler dev` (workerd, Miniflare;
 * no Cloudflare account), two units, each checked through the Worker:
 * signing in by name, a call over REST, the page saying its base, the
 * socket (Pairz's client, over the unit's `/oxian`), the two kept apart,
 * and everything still there after wrangler starts again on the same
 * storage. Exits 1 on the first thing that's wrong, stopping wrangler.
 *
 *   npm install && npm run smoke        # PORT=8975 by default
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { get } from "node:http";
import process from "node:process";
import { connect } from "pairz";

const PORT = Number(process.env.PORT ?? 8975);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const STATE = ".wrangler/smoke-state";
const UNITS = ["north", "south"];

const fail = (message: string): never => {
  throw new Error(message);
};
const same = (got: unknown, want: unknown, what: string) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fail(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
  console.log(`ok   ${what}`);
};

/** wrangler dev, on the smoke's storage, until it answers. */
async function start(): Promise<{ child: ChildProcess; log: () => string }> {
  let log = "";
  const child = spawn(
    "npx",
    [
      "wrangler",
      "dev",
      "--port",
      String(PORT),
      "--ip",
      "127.0.0.1",
      "--inspector-port",
      String(PORT + 1),
      "--persist-to",
      STATE,
    ],
    {
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "true" },
      stdio: ["ignore", "pipe", "pipe"],
      // Its own process group: npx, wrangler and workerd stop together (`stop`).
      detached: process.platform !== "win32",
    },
  );
  child.stdout!.on("data", (chunk) => log += chunk);
  child.stderr!.on("data", (chunk) => log += chunk);
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    if (child.exitCode !== null) fail(`wrangler dev exited:\n${log}`);
    const answer = await fetch(`${ORIGIN}/u/north/signin/dev`).catch(() => undefined);
    if (answer?.ok) return { child, log: () => log };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return fail(`wrangler dev didn't answer in a minute:\n${log}`);
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  // The whole group: killing npx alone leaves wrangler and workerd running, holding the
  // smoke's pipes open, so the smoke never exits (CI then waits out its timeout).
  const kill = (signal: NodeJS.Signals) => {
    try {
      if (process.platform !== "win32" && child.pid) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch { /* already gone */ }
  };
  kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
  kill("SIGKILL");
  child.stdout?.destroy();
  child.stderr?.destroy();
}

/** A page, as a browser navigating asks for it (fetch would say `sec-fetch-mode: cors`). */
const page = (path: string) =>
  new Promise<string>((resolve, reject) => {
    get(
      `${ORIGIN}${path}`,
      { headers: { accept: "text/html", "sec-fetch-mode": "navigate" } },
      (response) => {
        let text = "";
        response.on("data", (chunk) => text += chunk).on("end", () => resolve(text));
      },
    ).on("error", reject);
  });

/** A browser on one unit: its cookies, kept. */
function browser(unit: string) {
  const jar = new Map<string, string>();
  return async (method: string, path: string, body?: unknown) => {
    const response = await fetch(`${ORIGIN}/u/${unit}${path}`, {
      method,
      headers: {
        cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const set of response.headers.getSetCookie()) {
      const [pair] = set.split(";");
      jar.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    return response;
  };
}

const t0 = Date.now();
const built = spawnSync("npm", ["run", "build"], { stdio: "inherit" });
if (built.status !== 0) process.exit(1);
rmSync(STATE, { recursive: true, force: true });

let wrangler = await start();
const browsers = Object.fromEntries(UNITS.map((unit) => [unit, browser(unit)]));
const list = async (unit: string) =>
  await (await browsers[unit]("POST", "/api/actions/note.list", {})).json();
try {
  for (const unit of UNITS) {
    const ask = browsers[unit];
    same(
      (await (await ask("POST", "/signin/dev", { name: "Ana" })).json()).person,
      "ana",
      `${unit}: signed in by name`,
    );
    same(
      (await ask("POST", "/api/actions/note.add", { text: `${unit} 1` })).status,
      200,
      `${unit}: a call over REST`,
    );
    same(
      (await page(`/u/${unit}/`)).includes(`{"base":"/u/${unit}"}`),
      true,
      `${unit}: its page says its base`,
    );
    // The socket: Pairz's client, with a ticket the unit's /connect gives for the session.
    const client = connect({
      transport: {
        type: "websocket",
        config: { url: `ws://127.0.0.1:${PORT}/u/${unit}/oxian`, allowInsecureLoopback: true },
      },
      ticket: async () => (await (await ask("POST", "/connect")).json()).ticket,
      features: [],
    });
    try {
      await client.ready;
      same(await client.call("note.list", {}), [`${unit} 1`], `${unit}: a call over its socket`);
    } finally {
      await client.close().catch(() => {});
    }
  }
  same(await list("north"), ["north 1"], "units apart: north's notes");
  same(await list("south"), ["south 1"], "units apart: south's notes");

  // wrangler again, on the same storage: the notes and the sessions are the units' own.
  await stop(wrangler.child);
  wrangler = await start();
  same(await list("north"), ["north 1"], "after a restart: north's notes, its session still good");
  same(await list("south"), ["south 1"], "after a restart: south's notes");
  console.log(`The Workers smoke passed in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
} catch (error) {
  console.error(`FAIL ${(error as Error).message}\n--- wrangler ---\n${wrangler.log()}`);
  process.exitCode = 1;
} finally {
  await stop(wrangler.child);
}
// Done, whatever still holds the loop (a socket wrangler left half-open): the smoke says so and ends.
process.exit(process.exitCode ?? 0);
