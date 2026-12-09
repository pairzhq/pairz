/**
 * Every feature Pairz exports, by the layer it ships in (agreed for 1.0):
 *
 * - **standard:** with `pairz` itself;
 * - **package:** in a product package of its own, in this repository
 *   (`packages/<name>`, `@pairz/<name>`: see design/features.md);
 * - **private:** an app's own, never on the public pages (none now: hosted
 *   computers and apps went to Compass, which Pairz doesn't export).
 *
 * Features are found in the entry points (Pairz's `deno.json`'s `exports`,
 * and each package's): a feature no layer names stops the docs from being
 * made, so none goes missing, and one exported where its layer doesn't say
 * (a package's by Pairz) stops them too. A function that makes a feature (`openapi`) is described
 * as an example makes it.
 */
import type { Feature } from "../../runtime/mod.ts";

export type Layer = "standard" | "package" | "private";

export type Placed = {
  layer: Layer;
  /** The package it moves to, for a feature of the `package` layer. */
  package?: string;
  /** For a function that makes the feature: how to make one. */
  make?: (value: unknown) => Feature | Promise<Feature>;
  /** What the page says after its summary, whole: what its example is, or what its code can't say. */
  example?: string;
  /** The name its page goes by, when the example's isn't it (`openapi`, not `trips`). */
  name?: string;
};

const standard: Placed = { layer: "standard" };
const work: Placed = { layer: "package", package: "@pairz/work" };
const directory: Placed = { layer: "package", package: "@pairz/directory" };
const billing: Placed = { layer: "package", package: "@pairz/billing" };
const team: Placed = { layer: "package", package: "@pairz/team" };

/** A small API, for the example `openapi` feature. */
const TRIPS = {
  openapi: "3.1.0",
  info: { title: "Trips", version: "1.0.0" },
  servers: [{ url: "https://api.example.com/v2" }],
  paths: {
    "/trips": {
      get: {
        operationId: "listTrips",
        summary: "Lists the trips that match a search.",
        parameters: [{ name: "to", in: "query", schema: { type: "string" } }],
        responses: { "200": { description: "The trips." } },
      },
    },
    "/trips/{tripId}": {
      get: {
        operationId: "getTrip",
        summary: "Reads a trip.",
        parameters: [{ name: "tripId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "The trip." } },
      },
    },
  },
};

/** The layer of each export, by the name it's exported as. */
export const LAYERS: Record<string, Placed | "skip"> = {
  // Who people are, and where.
  identity: standard,
  spaces: standard,
  contacts: standard,
  googleSignIn: standard,
  devSignIn: standard,
  emailSignIn: standard,
  passwordSignIn: standard,
  email: {
    ...standard,
    example: [
      "## Mail in tests: the capture adapter",
      "",
      'Send invoices and receipts with `ctx.call("email.send", { to, subject, text, html, attachments })`.',
      "For tests, import `captureEmail` from `pairz/features/access/email`. Register the mailbox",
      "as an adapter and select it with the email resource:",
      "",
      "```ts",
      "const inbox = captureEmail();",
      "const mail = {",
      '  name: "test-mail", adapters: { email: { capture: inbox } },',
      '  resources: { email: { adapter: "capture", from: "billing@example.com" } },',
      "};",
      "```",
      "",
      "Run the app with `[email, mail]`, then read `inbox.messages` or empty it with `inbox.clear()`.",
      "For MIME source, import `mime` from the same entry point and call `mime(message, from).source`.",
      "Capture never sends, so an app whose `links` origin is public refuses to start with it, unless a test",
      "sets `email.capture.allowPublicOrigin: true`.",
      "[A complete test and .eml files on disk](../../build-compass/part-5-many-people-shipped/17-sign-in-and-people.md#the-test).",
    ].join("\n"),
  },
  spacesWeb: standard,
  contactsWeb: standard,
  spacesTerminal: standard,
  accessTerminal: standard, // its old name, until the old entry points go
  // Ways in.
  api: standard,
  apiWeb: standard,
  webShell: standard,
  webPage: standard,
  terminal: standard,
  terminalFeature: standard, // its old name, until the old entry points go
  terminalShell: standard,
  webLines: standard,
  mcp: standard,
  whatsapp: standard,
  whatsappWeb: standard,
  voice: standard,
  maintenance: standard,
  push: standard,
  pushWeb: standard,
  // Agents.
  models: {
    ...standard,
    example:
      "Its settings are the `provider` and `model` resources: each provider the app calls (`resources.provider.<name>`: `apiKey`, `baseURL`, `headers`, `adapter`, `catalog`, `retry`…) and aliases for models (`resources.model.<alias>`). [Models and providers](../../reference.md#models-and-providers) has each field.",
  },
  chat: standard,
  chatWeb: standard,
  chatChannels: standard,
  chatChannelsPtBr: standard,
  chatChannelsPtBR: standard, // its old name, until the old entry points go
  chatTerminal: standard,
  history: standard,
  memory: standard,
  memoryWeb: standard,
  memoryTerminal: standard,
  memoryExtraction: {
    ...standard,
    example:
      "Its settings are on [`memory`](memory.md)'s resource: `resources.memory.extractor` (the model, required), `every` (8 shared messages) and `quiet` (10 minutes, in ms).",
  },
  skills: standard,
  skillsWeb: standard,
  routines: standard,
  routinesWeb: standard,
  webTools: standard,
  mcpClient: standard,
  openapi: {
    ...standard,
    name: "openapi",
    make: (openapi) =>
      (openapi as (options: { name: string; spec: unknown }) => Feature)({
        name: "trips",
        spec: TRIPS,
      }),
    example:
      'Its Actions and tools come from your API\'s spec. This page describes `openapi({ name: "trips", spec })` for a spec with 2 operations, `listTrips` and `getTrip`.',
  },
  // Usage.
  usage: standard,
  usageFeature: standard, // its old name, until the old entry points go
  usageWeb: standard,
  usageTerminal: standard,
  // Packages of their own.
  boards: work,
  boardsWeb: work,
  documents: work,
  documentsWeb: work,
  directory: directory,
  directoryWeb: directory,
  directoryMember: {
    ...directory,
    make: (member) =>
      (member as (dir: unknown, org: unknown) => Feature)(
        { call: () => Promise.resolve(undefined), describe: () => ({ resources: {} }) },
        { id: "acme", name: "Acme", kind: "team" },
      ),
    example:
      "The directory gives each org's runtime this feature: `directoryMember(dir, org)`. This page describes it for an org named Acme.",
  },
  credits: billing,
  creditsWeb: billing,
  stripe: billing,
  stripeWebhook: billing,
  team: team,
  teamWeb: team,
  tiers: team,
  tiersWeb: team,
  // Computers people connect, and accounts people connect.
  computers: {
    ...standard,
    example: [
      "## A computer in tests",
      "",
      "`fakeComputer` from `pairz/testing` connects as the computer program does and answers its",
      "work without running anything: a command says `ran <command>`, files and jobs answer as",
      "they would. So an app tests its agents' computer work offline, and sees a command wait for",
      "its person's yes. The runtime listens on an in-process topic, and the computer connects there",
      "with a code its person made:",
      "",
      "```ts",
      "const topic = crypto.randomUUID();",
      "const runtime = await createRuntime({",
      '  store, features, transports: [{ type: "in-process", config: { topic } }],',
      "});",
      'const { code } = await runtime.call("computer.code", {}, { actor: ana });',
      "const computer = fakeComputer(topic, `code:${code}`);",
      "await computer.worker.ready;",
      'while (!(await runtime.query("desk.here", { in: space }, { actor: ana }))[0]?.online) {',
      "  await new Promise((resolve) => setTimeout(resolve, 10));",
      "}",
      "```",
      "",
      "Then the agent's `terminal` call waits on an approval (`approval.pending`) until",
      "`chat.approve` answers it, and `computer.asked` lists the work it was asked once it ran.",
      "`fakeComputer(topic, first, { workloads })` adds or replaces answers; stop it with",
      "`computer.worker.stop()`.",
    ].join("\n"),
  },
  computersWeb: standard,
  computersTerminal: standard,
  computerDownloads: standard,
  accounts: standard,
  accountsWeb: standard,
  // A test's helper, not a feature.
  testWho: "skip",
  // A language for the web's words, not a feature (hosts/web/pt-br).
  ptBR: "skip",
};
