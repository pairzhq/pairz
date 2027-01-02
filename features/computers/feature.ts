/**
 * Computers: people connect a machine (the computer program, run once, with
 * a one-time code) to a space, and the agents of that space's conversations
 * work on it. A computer is in its owner's Personal space, or shared into
 * others (its desks: one per space, with a folder of its own there), where
 * every member, and their agents, use it; each with their own shell, jobs
 * and browser, so they never tread on each other. A conversation more than
 * one space sees has no computer: a folder is one space's. Running commands,
 * starting jobs and writing files wait for a yes (once, for the
 * conversation, for a routine, or always), asked as chat asks for everything (its `ask`): of the
 * person the agent works for, or the computer's owner when they keep that to
 * themselves. The agent's turn waits for it, and goes on once it's answered,
 * the call running then. Work for platform staff on a computer that isn't
 * theirs (an actor marked `staff`) is all asked, of its owner, once at a
 * time, whatever the computer asks; and staff change nothing on it from its
 * panel, its previews included (see lib/where.ts, `staffOn`). What a job serves gets an address
 * of its own for the space's members (`computer.preview`, the `preview`
 * tool), once the app names a domain for previews (`computers: { previews }`:
 * see lib/previews.ts); published under a name (`computer.publish`, the
 * `publish` tool, which asks first), it's open to anyone at
 * `<name>.<domain>` on each of the app's publish domains (`computers:
 * { publish }`), kept running, and at custom domains of the org's own,
 * proven by a DNS TXT record (`domain.claim`, `domain.verify`: see
 * lib/domains.ts). A space's environment (variables and secrets, its
 * managers' `env.set`) is what its jobs and shells run with, and its apps
 * (see collections/envVar.ts); one may be several spaces', or all the org's,
 * and a name is there once in each. Secrets are sealed with `computers: { key }`.
 *
 * Files cross between a chat and its space's computer: an agent saves one
 * sent in the chat into the folder (`save_file`, a write like any other) and
 * sends one from the folder into the chat (`send_file`); a person puts files
 * there from the computer's page (`PUT /computers/upload`, streamed through
 * to it: lib/upload.ts), where they may change it (`computer.upload`).
 *
 * A computer also runs its owner's plans: Claude Code, Codex, Antigravity,
 * Grok Build or Cursor (its SDK), signed in there once (`computer.prepare`
 * readies the computer: awake, on the app's release, its CLIs as they are;
 * `computer.engines`, `computer.engine.login`, out with
 * `computer.engine.logout`), so an agent's model calls for them run on their
 * plan, through the CLI, instead of on an API key (the `claude-plan`,
 * `codex-plan`, `gemini-plan`, `grok-plan` and `cursor-plan` providers, see
 * resources/provider.ts and lib/engines.ts). The CLI is only the engine:
 * the agent's instructions replace its own (on Cursor, they go on top of its
 * own, as a rule), its built-in tools are off, and the agent's tools reach
 * it from the computer program.
 * Each is a person's plan to the models feature (`harness`), and
 * `computer.connected` (trusted code only) says which they've signed in.
 *
 * ```ts
 * features: [models, chat, ...access, computers],
 * resources: { agents: { assistant: { tools: ["terminal", "read_file", "web_search"] } } }
 * ```
 *
 * The computer program is `lib/program/main.ts` (`deno task computer`). It
 * connects to the owner as a `computer` worker, which `computer.admit` lets
 * in; the feature sends it work through `ctx.workers` (see lib/workloads.ts).
 */
import { failure, type Feature, personOf } from "../../runtime/mod.ts";
import { listing } from "../spaces/contract.ts";
import { UPDATE } from "./lib/program/release.ts";
import { previewRoutes } from "./lib/previews.ts";
import { UPLOAD, uploadRoute } from "./lib/upload.ts";
import { WORK } from "./lib/workloads.ts";

/** Collections a person reaches only their own of. */
const OWNED = new Set(["computer", "enrollment"]);
/** Its records that live in spaces. */
const PLACED = new Set(["desk", "preview", "envVar", "domain"]);

export default {
  requires: ["chat", "spaces"],
  // The jobs agents are told of, as releases before rc.106 kept them, kept as jobs, once per
  // store, before anything runs. Then what each job going was started for.
  upgrades: ["computer.upgradeJobs", "computer.upgradeJobAsks"],
  reshapes: { "envVar.seen": listing("envVar", "space") },
  workers: {
    computer: {
      admit: "computer.admit",
      ready: "computer.ready",
      gone: "computer.gone",
      // The work it serves, and a newer release when the app has one (the program updates itself).
      workloads: [...Object.values(WORK), UPDATE],
    },
  },
  // What jobs serve, at addresses of their own, once the app says where (`previews`); and files
  // put on a computer from its page. A host Route among them keeps them all here.
  routes: { ...previewRoutes, [UPLOAD]: uploadRoute },
  // Each person reaches their own computers and codes. None of the feature's records is written
  // directly from outside: which computer a desk or a preview is on is its Actions' to check.
  guard: (actor, { collection, access, direct }) => {
    if (direct && access === "write" && (OWNED.has(collection) || PLACED.has(collection))) {
      throw failure("forbidden", "Computers, and what's on them, change through their Actions.", {
        public: true,
      });
    }
    if (!OWNED.has(collection)) return undefined;
    const person = personOf(actor);
    return person ? { owner: person } : { owner: { $in: [] } };
  },
} satisfies Partial<Feature>;
