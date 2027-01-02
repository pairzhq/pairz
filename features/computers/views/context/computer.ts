/**
 * What an agent with computer tools knows each turn (the `computer`
 * context): that it works on this space's computers (whose they are), not a
 * machine of its own; where there are several, each (whose, a cloud computer
 * or someone's own machine, how it is now, its system, what it asks first)
 * and which is the default, as its tools take `computer` to use another;
 * where its folder is; what waits for a yes, from whom, and where they
 * answer (for platform staff, on a computer that isn't theirs: all of it,
 * from its owner, each time); and the space's environment its shell and jobs
 * have, by name. Where more than one space sees the conversation, that
 * there's no computer there, and what to do.
 */
import type { ViewContext } from "../../../../runtime/mod.ts";
import { personOf } from "../../../../runtime/mod.ts";
import { agentsShown, placeIn, type Thread } from "../../../chat/contract.ts";
import type { Desk } from "../../collections/desk.ts";
import type { EnvVar } from "../../collections/envVar.ts";
import { OS_NAMES } from "../../lib/program/release.ts";
import { hadIn } from "../../lib/env-places.ts";
import { tools } from "../../lib/tools.ts";
import { settingsOf } from "../../lib/settings.ts";
import type { ComputerWake } from "../../lib/wake.ts";
import { answererOf, isSpace, NO_ONE_SPACE, staffOn, stateOf } from "../../lib/where.ts";
import { nameOf, namesIn, outsideOf } from "../../../spaces/contract.ts";

const ASKED = { terminal: "run commands", jobs: "start jobs", writes: "write or edit files" };

/** A shell, by its path: bash, PowerShell 7 (`pwsh`) or Windows PowerShell. */
const shellOf = (path: string) =>
  /pwsh(\.exe)?$/i.test(path)
    ? "PowerShell 7 (pwsh): write PowerShell"
    : /powershell(\.exe)?$/i.test(path)
    ? "Windows PowerShell 5.1: write PowerShell"
    : "bash";

type Info = { os?: string; root?: string; windows?: string; shell?: string };

/** One of several computers, in a line: what it is, how it is, what it asks first. */
function lineOf(
  desk: Desk,
  person: string,
  asked: string[],
  shown: (id: string) => string,
  staff: boolean,
): string {
  const info = desk.info as Info | undefined;
  const whose = desk.owner === person ? `${shown(person)}'s own` : `${shown(desk.owner)}'s`;
  const kind = desk.status?.kind === "cloud" ? "a cloud computer" : "a machine";
  const system = info?.os
    ? `, ${OS_NAMES[info.os] ?? info.os}${info.shell ? ` (${shellOf(info.shell)})` : ""}`
    : "";
  const state = stateOf(desk);
  const how = state === "online"
    ? "online"
    : state === "asleep"
    ? "asleep: using it wakes it, in a few seconds"
    : state === "waking"
    ? "waking"
    : `offline until ${shown(desk.owner)} starts it again`;
  const answerer = answererOf(desk, person, staff);
  const asks = asked.length
    ? `${shown(answerer)} says yes before you ${asked.join(", ")}${staff ? ", each time" : ""}`
    : "nothing needs a yes";
  return `- ${desk.name ?? desk.computer}${desk.default ? " (the default)" : ""}: ${kind}, ` +
    `${whose}${system}; ${how}; ${asks}.`;
}

export default (thread: Thread, ctx: ViewContext): string | undefined => {
  const name = ctx.viewer?.name ?? "";
  const agent = agentsShown(ctx, [name])?.[name];
  // An agent from outside has none of its tools: nor is it told of them.
  if (agent?.outside || outsideOf(ctx.actor)) return undefined;
  // The computer's tools this agent has: listed, and still these (not another feature's of the
  // name, as webTools' web_search). Without one, the computer is nothing to it.
  const app = (ctx.resources.tools ?? {}) as Record<string, { run?: unknown }>;
  const has = (tool: string) =>
    !!agent?.tools?.includes(tool) && !!tools[tool] && app[tool]?.run === tools[tool].run;
  if (!Object.keys(tools).some(has)) return undefined;
  // What runs on the computer besides its terminal, jobs and files: as this agent has them.
  const runsThere = [has("browser") && "browser", has("web_search") && "web searches"]
    .filter(Boolean).join(" and ");
  const there = (window: string) =>
    runsThere
      ? `, and your ${runsThere} ${runsThere === "browser" ? "runs" : "run"} there too${
        has("browser") ? ` (${window})` : ""
      }`
      : "";
  const person = personOf(ctx.actor);
  // Where the conversation is.
  if (!person || !thread.in) return undefined;
  const place = placeIn(thread)!;
  if (!isSpace(place, ctx)) return NO_ONE_SPACE;
  const desks = ctx.db.collection<Desk>("desk").find({ in: place }, {
    sort: { seen: -1 },
  });
  if (desks.status !== "ready") return undefined;
  const here = [...desks.value].sort((a, b) => Number(!!b.default) - Number(!!a.default));
  // Staff's work on someone else's computer: its owner says yes to all of it, each time.
  const staff = (d: Desk) => staffOn(ctx.actor, d);
  const askedOn = (d: Desk) =>
    staff(d) ? Object.values(ASKED) : (d.approve ?? settingsOf(ctx).approve).map((w) => ASKED[w]);
  // People by name.
  const names = namesIn(ctx, [person, ...here.map((d) => d.owner)]);
  const shown = (id: string) => nameOf(id, names);
  if (here.length > 1) {
    const asking = here.some((d) => askedOn(d).length);
    return [
      `This space has ${here.length} computers, not machines of yours. Your computer tools ` +
      "use the default unless you name another: each takes `computer` (its name). Choose " +
      "by what the work needs, or as your person asks:",
      ...here.map((d) => lineOf(d, person, askedOn(d), shown, staff(d))),
      `On each, your terminal, jobs and files are in its folder for this space${
        there(
          "the browser hidden, unless you show its window on its owner's screen for them to " +
            "watch or step in",
        )
      }. A job runs on the computer that started it: give that one to its logs, to stop ` +
      "it, or to preview it.",
      ...(asking
        ? [
          "Where a yes is needed, the tool asks, and you wait. They see your request where " +
          "they talk with you and answer there (on the web, a card in the conversation; in " +
          "the terminal, a line above where they type, answered with /approve). Once they " +
          "answer, it runs, and you go on with what it returned (or their no). Reading " +
          "files, listing and searching need no yes.",
        ]
        : []),
    ].join("\n");
  }
  const desk = here.find((d) => d.online);
  if (!desk) {
    const make = (ctx.resources.computerWake as ComputerWake | undefined)?.make;
    // Where something wakes computers (cloud computers), using one that's asleep wakes it.
    if (here.length && (ctx.resources.computerWake as { wake?: string } | undefined)?.wake) {
      return `This space's computer, ${here[0].name ?? "theirs"}, is offline or asleep. ` +
        "If the app hosts it (a cloud computer), your computer tools wake it: the first " +
        `call waits a few seconds. If not, they won't work until ${
          shown(here[0].owner)
        } starts it again.`;
    }
    return here.length
      ? `This space's computer, ${here[0].name ?? "theirs"}, is offline, so your computer ` +
        `tools won't work until ${shown(here[0].owner)} starts it again.`
      : "This space has no computer, so your computer tools won't work until someone " +
        "connects one, or adds one of theirs" +
        (make && agent?.tools?.includes(make)
          ? `, or you make a cloud computer with ${make}.`
          : ".");
  }
  const owned = desk.owner === person ? `${shown(person)}'s own` : `${shown(desk.owner)}'s`;
  const info = desk.info as Info | undefined;
  const sep = info?.os === "win32" ? "\\" : "/";
  const asked = askedOn(desk);
  const answerer = shown(answererOf(desk, person, staff(desk)));
  return [
    `You work on this space's computer, ${desk.name ?? "theirs"} (${owned}${
      info?.os ? `, ${OS_NAMES[info.os] ?? info.os}` : ""
    }), not on a machine of yours: your terminal, jobs and files are in its folder for ` +
    `this space (${info?.root ? `${info.root}${sep}${desk.folder}` : desk.folder}${
      info?.shell ? `; its shell is ${shellOf(info.shell)}` : ""
    })${
      there(
        info?.windows === "never"
          ? "the browser hidden: its owner doesn't let it show windows"
          : "the browser hidden, unless you show its window on their screen for them to " +
            "watch or step in: to sign in, say",
      )
    }.`,
    ...(staff(desk)
      ? [
        `${shown(person)} is here as staff, and this computer is ${answerer}'s: before you ` +
        `${asked.join(", ")}, ${answerer} says yes, each time. The tool asks them, and you ` +
        `wait: tell ${shown(person)} you're waiting for ${answerer}'s yes. Once they ` +
        `answer, it runs, and you go on with what it returned (or their no). Reading ` +
        `files, listing and searching need no yes.`,
      ]
      : asked.length
      ? [
        `Before you ${asked.join(", ")}, ${answerer} says yes: the tool asks them, and you ` +
        `wait. They see your request where they talk with you and answer there (on the ` +
        `web, a card in the conversation; in the terminal, a line above where they type, ` +
        `answered with /approve). Once they answer, it runs, and you go on with what it ` +
        `returned (or their no). Reading files, listing and searching need no yes.`,
      ]
      : []),
    ...environment(ctx, place),
  ].join("\n");
};

/**
 * The space's environment its computers get, by name (never a value): what
 * the agent's shell and jobs already have.
 */
function environment(ctx: ViewContext, space: string): string[] {
  const vars = ctx.db.collection<EnvVar>("envVar").find({
    ...hadIn([space]),
    app: { $exists: false },
  }, {
    sort: { name: 1 },
  });
  if (vars.status !== "ready") return [];
  const names = vars.value.filter((v) => v.computers).map((v) =>
    v.secret ? `${v.name} (a secret)` : v.name
  );
  return names.length
    ? [
      `Your shell and jobs here have this space's environment: ${names.join(", ")}. Use them ` +
      "by name ($NAME); never print or repeat a secret's value.",
    ]
    : [];
}
