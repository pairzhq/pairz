/**
 * The directory's front end's words are the app's to change, under the keys they had in the web
 * shell (`shell.<key>`): drawn with every word replaced by its key nothing English is left; drawn
 * with none given the English is as it was; and in another language a plural and a blank follow
 * that language.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "pairz/testing";
import type { ViewContext } from "pairz";
import { setWords } from "pairz/web/words";
import { englishLeft, pseudoWords } from "pairz/testing/words";
import type {
  ApprovedPlugin,
  ConsoleOrg,
  ConsolePartner,
  ConsolePayouts,
  GiftCode,
  Orgs,
} from "../web.tsx";
import {
  codeStatus,
  dayOf,
  dollarsOf,
  newCodeOf,
  statusOf,
} from "../features/directory/lib/web/codes.ts";
import { partnerAsked, type PartnerForm } from "../features/directory/lib/web/partners.ts";
import { standingName } from "../features/directory/lib/web/lists.ts";
import { refreshOrgs } from "../features/directory/lib/web/orgs.ts";
import { orgView } from "../features/directory/lib/web/org.tsx";
import { NewOrg, orgsPalette, OrgSwitcher } from "../features/directory/lib/web/switcher.tsx";
import {
  consoleView,
  DeleteDialog,
  type Doing,
  MoveDialog,
  RenameDialog,
  Row,
  SuspendDialog,
} from "../features/directory/lib/web/console.tsx";
import {
  NewCode,
  Revoke,
  Row as CodeRow,
  ShownOnce,
} from "../features/directory/lib/web/console-codes.tsx";
import {
  EndPartner,
  PartnerDialog,
  PartnerRow,
} from "../features/directory/lib/web/console-partners.tsx";
import {
  ApprovePayouts,
  PayoutsShown,
  SettlePayout,
} from "../features/directory/lib/web/console-payouts.tsx";
import {
  PartnerShown,
  type PartnerStanding,
  partnerView,
  PayeeDialog,
} from "../features/directory/lib/web/partner.tsx";
import {
  ApproveVersion,
  VersionRow,
  WithdrawVersion,
} from "../features/directory/lib/web/console-plugins.tsx";
import { say } from "../features/directory/lib/web/words.ts";
import { wordsDoc } from "./words.ts";

const noCall = () => Promise.resolve({} as never);
const at = "2026-10-30T09:00:00.000Z";

const ctx = (
  hints: Record<string, unknown> = {},
  resources: Record<string, Record<string, unknown>> = {},
): ViewContext<ReactNode> => ({
  db: {
    collection: () => ({
      query: () => ({ status: "ready", value: undefined }),
      find: () => ({ status: "ready", value: [] }),
      findOne: () => ({ status: "ready", value: { _id: "x" } }),
    }),
  } as unknown as ViewContext<ReactNode>["db"],
  resources,
  name: "test",
  viewer: { name: "ana" },
  hints,
  show: () => null,
  call: noCall,
  emit: () => Promise.resolve(),
});

const orgs: Orgs = {
  person: "ana",
  email: "ana@example.com",
  current: "acme",
  orgs: [
    { id: "me", name: "ana", kind: "personal" },
    { id: "acme", name: "Acme", kind: "team" },
    { id: "lab", name: "Lab", kind: "team", suspended: true },
  ],
  invites: [
    { id: "i1", org: "zed", name: "Zed", role: "member", from: "Maya", at },
    { id: "i2", org: "kay", name: "Kay", role: "guest", at },
  ],
  staff: true,
  asStaff: false,
};
const acme = orgs.orgs[1];
const consoleOrg = (more: Partial<ConsoleOrg> = {}): ConsoleOrg => ({
  ...acme,
  by: "ana",
  members: 3,
  placement: { schema: "org_acme" },
  summary: { people: 3, spaces: 2, active: at },
  at,
  ...more,
});
const code = (more: Partial<GiftCode> = {}): GiftCode => ({
  id: "c1",
  short: "GIFT-12",
  amount: 25.5,
  at,
  expires: "2100-01-01",
  until: "2099-12-01",
  note: "Conference",
  ...more,
} as GiftCode);

/** A month's payouts, every state there is among them. */
const payouts = (more: Partial<ConsolePayouts> = {}): ConsolePayouts => {
  const row = { title: "Lee", held: 5, paid: 0, paying: 1 };
  const made = { month: "2026-11", amount: 20, by: "sam", at };
  return {
    on: true,
    month: "2026-12",
    hold: 14,
    minimum: 10,
    sandbox: true,
    partners: [
      { ...row, partner: "lee", pending: 25, pays: 25, can: true },
      { ...row, partner: "ana", pending: 25, pays: 25, can: false },
      { ...row, partner: "bo", pending: 2, pays: 0, can: true, paying: 3 },
      { ...row, partner: "cy", pending: -4, pays: 0, can: true },
    ],
    payouts: [
      { ...made, partner: "lee", state: "approved", byHand: true },
      { ...made, partner: "ana", state: "sending" },
      { ...made, partner: "bo", state: "paid", ref: "1234" },
      { ...made, partner: "cy", state: "failed" },
      { ...made, partner: "di", state: "returned" },
    ],
    ...more,
  };
};

/** What a partner sees of itself. */
const standing = (more: Partial<PartnerStanding> = {}): PartnerStanding => ({
  title: "Lee",
  link: "/join/lee",
  plugins: [{ name: "reviews", version: "1.2.0", priced: ["1.2.0"] }, {
    name: "notes",
    priced: [],
  }],
  brought: 4,
  earnings: {
    paying: 2,
    pending: 25,
    held: 5,
    paid: 20,
    hold: 14,
    minimum: 10,
    sandbox: true,
    payouts: [{ month: "2026-11", amount: 20, state: "paid" }],
  },
  payee: { made: true, ready: false },
  ...more,
});

const partner = (more: Partial<ConsolePartner> = {}): ConsolePartner => ({
  partner: "lee",
  org: "acme",
  orgName: "Acme",
  title: "Lee",
  plugin: "reviews",
  plugins: [{ name: "reviews", version: "1.0.0" }, { name: "notes" }],
  terms: { percent: 12.5, keep: 2 },
  brought: 2,
  by: "sam",
  at,
  ...more,
});

const version: ApprovedPlugin = {
  plugin: "reviews",
  version: "1.0.0",
  hash: "ab".repeat(32),
  by: "sam",
  at,
};

const doing = (what: Doing["what"], org = consoleOrg()): Doing => ({ what, org });
const noop = () => {};

/** Only what a person reads or hears: text, and the attributes read aloud or shown on hover. */
const shown = (markup: string) =>
  markup.replace(/<([a-z0-9]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>/g, (_, tag, attributes) => {
    const kept = [
      ...attributes.matchAll(/\s((?:aria-label|aria-valuetext|title|placeholder|alt)="[^"]*")/g),
    ];
    return tag === "code" ? "<c>" : `<${tag}${kept.map((k) => ` ${k[1]}`).join("")}>`;
  }).replace(/<\/code>/g, "</c>").replace(/ aria-label="Close"/g, ""); // the toolkit dialog's own button: the toolkit's word

/** Everything, as staff see it: said here, since the page's orgs are what the last test left them. */
async function draw(): Promise<string> {
  const fetched = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(Response.json(orgs))) as typeof fetch;
  await refreshOrgs().finally(() => globalThis.fetch = fetched);
  const parts: ReactNode[] = [];
  parts.push(
    <OrgSwitcher
      orgs={orgs}
      here={acme}
      standing={{ role: "owner", staff: false }}
      staff={false}
      onNew={noop}
    />,
    <OrgSwitcher
      orgs={orgs}
      here={acme}
      standing={{ role: "owner", staff: false }}
      staff
      onNew={noop}
    />,
    <OrgSwitcher
      orgs={orgs}
      here={orgs.orgs[0]}
      standing={{ role: "owner", staff: false }}
      staff={false}
      onNew={noop}
    />,
    // On the rail, the sidebar folded: with invitations waiting, as staff, and with none.
    <OrgSwitcher orgs={orgs} here={acme} staff={false} onNew={noop} rail />,
    <OrgSwitcher orgs={orgs} here={acme} staff onNew={noop} rail />,
    <OrgSwitcher orgs={{ ...orgs, invites: [] }} here={acme} staff={false} onNew={noop} rail />,
    <NewOrg open onClose={noop} />,
    orgView(null, ctx({}, {})),
    consoleView(null, ctx({ query: {} })),
    consoleView(null, ctx({ query: { tab: "codes" } })),
    consoleView(null, ctx({ query: { tab: "partners" } })),
    consoleView(null, ctx({ query: { tab: "payouts" } })),
    consoleView(null, ctx({ query: { tab: "plugins" } })),
    ...[payouts(), payouts({ partners: [], payouts: [], minimum: undefined })].map((list) => (
      <PayoutsShown list={list} busy={false} onApprove={noop} onCheck={noop} onSettle={noop} />
    )),
    ...[payouts(), payouts({ byHand: true })].map((list) => (
      <ApprovePayouts
        open
        list={list}
        close={noop}
        onDone={noop}
        onChanged={() => Promise.resolve()}
      />
    )),
    <SettlePayout payout={payouts().payouts[0]} close={noop} onDone={noop} />,
    partnerView(null, ctx({})),
    ...[
      standing(),
      standing({ ended: at, plugins: [], earnings: undefined, payee: { made: false } }),
      standing({ payee: { made: true, ready: true } }),
    ].map((mine) => (
      <PartnerShown
        standing={mine}
        origin="https://x"
        call={() => Promise.reject(new Error("no call"))}
        onChange={() => Promise.resolve()}
      />
    )),
    <PayeeDialog open close={noop} toForm={() => Promise.resolve()} />,
    <Row org={consoleOrg({ partner: "lee" })} here inAsStaff onDo={noop} />,
    <Row
      org={consoleOrg({ kind: "personal", suspended: true, summary: undefined })}
      here={false}
      inAsStaff={false}
      onDo={noop}
    />,
    <RenameDialog doing={doing("rename")} close={noop} finished={noop} />,
    <SuspendDialog doing={doing("suspend")} close={noop} finished={noop} />,
    <SuspendDialog
      doing={doing("suspend", consoleOrg({ suspended: true }))}
      close={noop}
      finished={noop}
    />,
    <MoveDialog doing={doing("move")} close={noop} finished={noop} />,
    <DeleteDialog doing={doing("delete")} close={noop} finished={noop} />,
    <CodeRow code={code()} orgName={() => "Acme"} onRevoke={noop} />,
    <CodeRow code={code({ org: "acme", claimed: at })} orgName={() => "Acme"} onRevoke={noop} />,
    <CodeRow
      code={code({ expires: undefined, until: undefined })}
      orgName={() => "Acme"}
      onRevoke={noop}
    />,
    <NewCode open close={noop} onMade={noop} />,
    <ShownOnce made={{ code: "ABCD-EFGH", amount: 25 }} close={noop} />,
    <Revoke code={code()} close={noop} onDone={noop} />,
    <PartnerRow partner={partner()} origin="https://x" onChange={noop} onEnd={noop} />,
    <PartnerRow
      partner={partner({ ended: at, plugin: undefined, plugins: [], terms: { percent: 5 } })}
      origin="https://x"
      onChange={noop}
      onEnd={noop}
    />,
    <PartnerDialog open orgs={[consoleOrg()]} close={noop} onDone={noop} />,
    <PartnerDialog open partner={partner()} orgs={[]} close={noop} onDone={noop} />,
    <VersionRow version={version} onWithdraw={noop} />,
    <VersionRow version={{ ...version, withdrawn: at, withdrawnBy: "kim" }} onWithdraw={noop} />,
    <ApproveVersion open close={noop} onDone={noop} />,
    <WithdrawVersion version={version} close={noop} onDone={noop} />,
    <EndPartner partner={partner()} close={noop} onDone={noop} />,
    <EndPartner partner={partner({ ended: at })} close={noop} onDone={noop} />,
  );
  return parts.map((node) => renderToStaticMarkup(<>{node}</>)).join("\n")
    .replace(/<style[\s\S]*?<\/style>/g, "");
}

/** What the plain functions say: palette groups, standing, codes, dates and money. */
function sayings(): string {
  const groups = orgsPalette(orgs, acme, { role: "owner", staff: false });
  const members = orgsPalette({ ...orgs, invites: [], staff: false }, acme, {
    role: "member",
    staff: false,
  });
  const created = groups.flatMap((g) => g.items).find((i) => i.key === "org:new")?.step;
  return JSON.stringify([
    groups,
    created?.items?.("Plans"),
    created?.items?.("x".repeat(90)),
    members,
    standingName({ role: null, staff: true }),
    (["waiting", "claimed", "revoked", "expired"] as const).map((s) => statusOf(s).label),
    newCodeOf({ amount: "nope", expires: "", until: "", note: "" }),
    ...(["org", "partner", "title", "percent", "keep"] as const).map((wrong) => {
      const form: PartnerForm = {
        partner: "lee",
        org: "acme",
        title: "Lee",
        plugins: "",
        plugin: "",
        percent: "5",
        keep: "",
      };
      return partnerAsked({ ...form, [wrong]: wrong === "keep" ? "-1" : "" });
    }),
  ], (key, value) => ["key", "keywords", "icon", "tone"].includes(key) ? undefined : value);
}

test("approving payouts says what it does, and each amount; saying what became of one, which", () => {
  const drawn = (list: ConsolePayouts) =>
    renderToStaticMarkup(
      <ApprovePayouts open list={list} close={noop} onDone={noop} onChanged={noCall} />,
    );
  const sent = drawn(payouts());
  for (const said of ["Pay $25", "<dd>$25</dd>", "The money goes out"]) assert(sent.includes(said));
  // Paid by hand, nothing goes out as they approve, so it doesn't say it does.
  const byHand = drawn(payouts({ byHand: true }));
  assert(byHand.includes("Approve $25") && byHand.includes("Nothing is sent from here"));
  assert(!byHand.includes("The money goes out"));
  const settled = renderToStaticMarkup(
    <SettlePayout payout={payouts().payouts[0]} title="Lee" close={noop} onDone={noop} />,
  );
  assert(settled.includes("Lee · November 2026") && settled.includes("$20"), settled);
});

test("with every word replaced, no English of the directory's front end is left", async () => {
  const restore = setWords({ ...pseudoWords("shell"), ...pseudoWords("directory") });
  try {
    const markup = await draw();
    assertEquals(englishLeft(shown(markup), "shell"), []);
    assertEquals(englishLeft(shown(markup), "directory"), []);
    for (
      const key of [
        "newOrg",
        "createOrg",
        "deleteForGood",
        "takeItBack",
        "notShownAgain",
        "partners",
        "makePartner",
        "endAbout",
        "approvePayoutsAbout",
        "approveByHandAbout",
        "settleAbout",
        "yourLinkAbout",
        "payeeNone",
        "pluginsAbout",
        "withdrawAbout",
      ]
    ) assert(markup.includes(`«shell.${key}»`), key);
    assertEquals(englishLeft(sayings(), "shell"), []);
    assertStringIncludes(sayings(), "«shell.orgSettings»");
    assertStringIncludes(sayings(), "«shell.allOrgsConsole»");
  } finally {
    restore();
  }
});

test("with none given, the directory's front end says what the shell always did", async () => {
  const markup = await draw();
  for (
    const phrase of [
      "Signed in as",
      "New organization",
      "Create organization",
      "Enter as staff",
      "New gift code",
      "Take it back",
      "Delete for good",
      "Credits lapse",
      "Make the partner",
      "of what its orgs pay",
      "End the link",
    ]
  ) assertStringIncludes(markup, phrase);
  for (const phrase of ["Organization settings", "About this organization", "All orgs (console)"]) {
    assertStringIncludes(sayings(), phrase);
  }
  assertEquals(statusOf(codeStatus(code())).label, "Waiting");
  assertEquals(dayOf("2026-10-30T09:00:00Z"), "Oct 30, 2026");
  assertEquals(dollarsOf(25), "$25");
  assertEquals(dollarsOf(25.5), "$25.50");
  assertEquals(newCodeOf({ amount: "0", expires: "", until: "", note: "" }), {
    error: "Say how many dollars of credits.",
  });
});

test("in another language a plural and a blank follow that language", async () => {
  const restore = setWords({
    "shell.footAll": { one: "{count} organização", other: "{count} organizações" },
    "shell.codesCount": { one: "{count} código", other: "{count} códigos" },
    "shell.termsLapse": "Os créditos vencem em {lapse}",
    "shell.codeWaiting": "Aguardando",
  });
  try {
    assertEquals(say("footAll", { count: 1 }), "1 organização");
    assertEquals(say("footAll", { count: 3 }), "3 organizações");
    assertEquals(say("codesCount", { count: 2 }), "2 códigos");
    const markup = await draw();
    assertStringIncludes(markup, "Os créditos vencem em ");
    assertStringIncludes(markup, "Aguardando");
  } finally {
    restore();
  }
});

test("WORDS.md lists the keys as defined (deno run -A packages/directory/tests/words.ts)", () => {
  assertEquals(readFileSync(new URL("../WORDS.md", import.meta.url), "utf8"), wordsDoc());
});
