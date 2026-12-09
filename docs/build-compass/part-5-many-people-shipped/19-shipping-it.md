---
title: "Chapter 19: Shipping it"
description: "Compass kept and served: SQLite and files on this machine, PostgreSQL with one schema for the directory and one for every org, one process writing at a time, measurements over OpenTelemetry, and the check in CI. The app's features don't change: the host chooses."
section: Build Compass
order: 190
status: stable
---

# Chapter 19: Shipping it

> Part 5 · Code: `chapter-19` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [stores](../../operations/stores.md), [metrics](../../operations/metrics.md),
> [serving on the web](../../guides/serving-on-the-web.md),
> [when another process takes an org](../../guides/many-orgs.md#when-another-process-takes-an-org)

## The pain

Everything so far was gone when the server stopped. Shipping means keeping it, and keeping it is
where apps grow a second set of rules: a database layer that differs between development and
production, two servers writing to one database during a deploy, large files bloating every row, and
no idea how long the model calls take.

## The problem

You want Compass kept, on SQLite and files on one machine, and on PostgreSQL in production, with the
same features and tests on both. Many orgs should share a database without reaching each other's
rows. During a deploy, only one process should write. Large values should be kept once, apart. The
runtimes should report how they're doing, without code of yours. And `npm run check` should run on
every push.

## The request

```text
Read node_modules/pairz/AGENTS.md ("The record and bytes"), operations/stores.md,
operations/metrics.md, serving-on-the-web.md, and many-orgs.md ("When another process takes an
org"). Keep Compass: SQLite and files on this machine, PostgreSQL with `DATABASE_URL` (the
directory in a schema of its own, every org a tenant of another, one process writing at a
time), each org's large values as files on SQLite; serve it with Pairz's `serve`; send the
runtimes' measurements over OTLP when an endpoint is set; run `npm run check` in CI. Test that
everything outlives the process, on SQLite, and on PostgreSQL when `PAIRZ_TEST_POSTGRES_URL` is
set.
```

## The solution

Six files change: `git diff chapter-18 chapter-19`. `app.ts` isn't one of them.

### Where it's kept

`host/stores.ts` is new. It returns where the directory and each org are kept:

```ts
export type Storage = {
  /** The directory's store, or an org's. */
  storeOf(org?: string): Promise<Store>;
  /** Where an org's large values live, when not in its store. */
  blobsOf?(org: string): Blobs;
  /** One writer at a time: the lease `serve` takes before it opens the app. */
  hold?: (holding: Holding) => Promise<{ release(): Promise<void> }>;
  /** Closes what the stores share (the pool), after every store. */
  close(): Promise<void>;
};
```

On PostgreSQL:

```ts
if (options.url) {
  // Loaded only when asked for: PostgreSQL's client is more to load than SQLite's.
  const { lease, postgresPool, postgresStore } = await import("pairz/stores/postgres");
  const pool = await postgresPool({ url: options.url });
  const schemas = options.schemas ?? { directory: "directory", orgs: "orgs" };
  return {
    storeOf: (org) =>
      org
        ? postgresStore({ pool, schema: schemas.orgs, tenant: org })
        : postgresStore({ pool, schema: schemas.directory }),
    ...(pool.server
      ? { hold: (on: Holding) => lease(pool, { revision: options.revision ?? 0, ...on }) }
      : {}),
    close: () => pool.close(),
  };
}
```

and on SQLite:

```ts
await mkdir(`${options.dir}/orgs`, { recursive: true });
return {
  storeOf: (org) =>
    sqliteStore({
      path: org ? `${options.dir}/orgs/${org}.sqlite` : `${options.dir}/directory.sqlite`,
    }),
  blobsOf: (org) => fileBlobs({ dir: `${options.dir}/blobs/${org}` }),
  close: async () => {},
};
```

- **PostgreSQL: one pool, two schemas.** The directory is schema `directory`; every org is a
  _tenant_ of schema `orgs`, its rows kept apart by the store. That's production's placement.
- **One writer at a time.** On a PostgreSQL server, `hold` is a lease that `serve` takes before it
  opens the app. A newer deploy asks the one before to hand over. An in-process engine has no lease.
- **SQLite: a file for the directory and one per org,** and each org's large values as files beside
  them, chosen before the store fills.
- **Memory stays the default** (`inMemory()`), for trying things out and tests.

`host/compass.ts` takes `storage` and `metrics` in its config, and gives each org's runtime its
store, its blobs and the meter.

### Served for a deploy

`server.ts` is rewritten for a deploy, as Getting Started's last chapter and production's are. It
chooses the stores from the environment, and serves with Pairz's `serve`:

```ts
const stores = await storage({
  url: env.DATABASE_URL,
  dir: env.COMPASS_DATA || ".data",
  revision: Number(env.COMPASS_REVISION ?? 0),
});
```

```ts
const metrics = env.OTEL_EXPORTER_OTLP_ENDPOINT
  ? createMetrics({
    resource: { "service.name": "compass" },
    exporters: [otlp({ url: env.OTEL_EXPORTER_OTLP_ENDPOINT, headers })],
  })
  : undefined;
```

- **`serve` listens first, takes the lease if there is one, then opens Compass.** A `SIGTERM` stops
  it, and the stores' pool closes last.
- **Measurements, with an endpoint.** One meter for the directory and every org, sent over
  OpenTelemetry's protocol when `OTEL_EXPORTER_OTLP_ENDPOINT` is set, with its headers.
- **`COMPASS_ORIGIN` is the public address.** Through chapter 17's rule, it also turns off dev
  sign-in and captured mail.
- **`LINKS_SECRET` should be kept across starts.** Without it, a new one is made each start, and the
  server warns: "No LINKS_SECRET: links and MCP's conversations start over."

`.env.example` lists every new variable, each with what happens without it.

### The check in CI

`.github/workflows/check.yml` runs `npm install` and `npm run check` on Node 24 for every push, with
a PostgreSQL server beside it:

```yaml
services:
  postgres:
    image: postgres:17
    env:
      POSTGRES_PASSWORD: postgres
    ports: ["5432:5432"]
    options: >-
      --health-cmd pg_isready --health-interval 5s --health-timeout 5s --health-retries 10
env:
  PAIRZ_TEST_POSTGRES_URL: postgres://postgres:postgres@localhost:5432/postgres
```

The workflow is written, but it hasn't run yet: nothing has been pushed. Its first run is the first
time the PostgreSQL test meets a real PostgreSQL server.

### The tests

`tests/19-kept.test.ts` opens the real host on a store, makes an org, Acme, and in it a document
long enough to be kept as a blob and a chat with North. It closes everything, opens a second host on
the same stores, and finds the document and the chat. On SQLite, in a temporary folder:

```ts
test("kept on SQLite: the directory, the org and its work outlive the process; long text as files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "compass-"));
  const stores = await storage({ dir });
  await keptOn(stores);
  await stores.close();
  assert.deepEqual((await readdir(dir)).sort(), ["blobs", "directory.sqlite", "orgs"]);
  const [org] = await readdir(join(dir, "blobs"));
  assert.equal((await readdir(join(dir, "blobs", org))).length > 0, true);
});
```

On PostgreSQL, when `PAIRZ_TEST_POSTGRES_URL` is set, with schemas of the run's own, so a database
shared with others keeps theirs:

```ts
const POSTGRES = process.env.PAIRZ_TEST_POSTGRES_URL;
test(
  "kept on PostgreSQL: the same, the directory and every org in schemas of their own",
  { skip: POSTGRES ? false : "set PAIRZ_TEST_POSTGRES_URL to run it on PostgreSQL" },
```

The PostgreSQL case was run for this chapter on PGlite, PostgreSQL compiled to run inside the
process, through the same PostgreSQL code: it passed. It hasn't run against a PostgreSQL server yet;
CI's service will be the first.

### What Pairz guarantees

- **Three stores, one behaviour.** The same features and tests on memory, SQLite and PostgreSQL;
  only the host chooses.
- **Tenants kept apart by the store.** Many orgs share a schema, and each store reads and writes
  only its own rows.
- **One writer at a time.** On PostgreSQL, the lease, taken before the app opens. A process that
  loses its store answers 503, and `serve` stops it.
- **Large values kept once, apart.** A string over 16 KiB, such as a long document or a file,
  becomes a blob by its hash; with `fileBlobs`, a file. Features, queries and Views never see the
  difference.
- **Measurements without code.** Model calls (time, tokens, cost), jobs and commits, by runtime.

## Review it

1. **The store and blobs are the host's choice, from the environment** (AGENTS.md: "Settings are
   resources, not code"; stores.md: "Three stores, one behavior"). `app.ts` doesn't change.
2. **One writer per store** (serving-on-the-web.md; many-orgs.md: "When another process takes an
   org"): the lease, with `serve`.
3. **Secrets from the environment, kept across starts** (`LINKS_SECRET`), never committed: `.data/`
   and `.env` are git-ignored.
4. **Blobs chosen before the store fills** (stores.md, "Blobs"): each org's in its own folder from
   the start.
5. **The check runs in CI, PostgreSQL included.** Names match the reference and the `.d.ts`, not
   memory: `postgresPool`, `postgresStore({ pool, schema, tenant })`, `lease`, `sqliteStore`,
   `fileBlobs`, `serve`, `createMetrics`, `otlp`.

## Check it works

```sh
npm run check
```

The new tests, and the totals:

```text
✔ kept on SQLite: the directory, the org and its work outlive the process; long text as files (226.220375ms)
﹣ kept on PostgreSQL: the same, the directory and every org in schemas of their own (0.05075ms) # set PAIRZ_TEST_POSTGRES_URL to run it on PostgreSQL
ℹ tests 36
ℹ pass 35
ℹ fail 0
ℹ skipped 1
```

With PGlite installed for the run (`npm install --no-save @electric-sql/pglite@0.4.5`) and
`PAIRZ_TEST_POSTGRES_URL=":memory:"`, the PostgreSQL case runs:

```text
✔ kept on SQLite: … (331.526708ms)
✔ kept on PostgreSQL: the same, the directory and every org in schemas of their own (1067.01925ms)
```

A real restart, on SQLite in `.data` (`npm start`):

1. Ana signs in by name, opens her Personal space's Board, makes a board and adds "Kept across
   restarts".
2. The server stops. `.data` holds `directory.sqlite` and `orgs/p-f2126a9d-3b0.sqlite`: her personal
   org, by the id the directory gave it.
3. It starts again, Ana signs in again, and the board shows the card.

The start script turns off Node's warning that SQLite is experimental.

## What this unlocks

- **Compass, kept.** On one machine with SQLite, or in production on PostgreSQL, with nothing in the
  app changed.
- **Deploys that don't collide.** One process writes at a time, and the old one hands over.
- **A check on every push,** PostgreSQL included, once the workflow runs.

## Your challenge

Deploy it. Pick a platform that runs Node 24 and gives you PostgreSQL, set `DATABASE_URL`,
`COMPASS_ORIGIN`, `LINKS_SECRET` and a mail key, and push. Then review your agent's deploy files
with this chapter's checks: where does each secret come from, and is there one instance writing at a
time?

Next, your board, or Pairz's.
