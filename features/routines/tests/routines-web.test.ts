/**
 * Routines on the web, their logic: how one stands (on, paused, done,
 * failing, unable to run as its maker), what the schedule picker starts
 * with and gives back (each kind, and a schedule read back into it), the
 * examples an empty tab offers (each a schedule that reads), the paths
 * to a routine, its space's tab and its chats, what starts one, in words, and
 * what one says of what started it.
 */
import { assertEquals, assertThrows } from "@std/assert";
import { aboutOf, filled, filledIn } from "../lib/about.ts";
import { chatTitle, nameFrom } from "../lib/routines.ts";
import { normalize, oftenPerDay, type Schedule } from "../lib/schedule.ts";
import {
  eventSaid,
  EXAMPLES,
  givenOf,
  picking,
  routinePath,
  routinesTab,
  standingOf,
  threadPath,
  whenSaid,
} from "../lib/web/routines.ts";
import { setWords } from "../../../hosts/web/words.ts";
import { test } from "../../../testing/mod.ts";

test("a run's chat: named by its template, in its timezone; a frequent one says how many", () => {
  const at = "2026-11-02T12:30:00.000Z";
  const daily: Schedule = { kind: "daily", time: "09:30", timezone: "America/Sao_Paulo" };
  const hourly: Schedule = { kind: "hours", every: 1 };
  const often: Schedule = { kind: "cron", cron: "*/5 * * * *", timezone: "UTC" };
  // By default: its name and the day, the time too for what may run more than daily.
  assertEquals(chatTitle({ name: "News", schedule: daily }, at), "News · 2026-11-02");
  assertEquals(chatTitle({ name: "News", schedule: hourly }, at), "News · 2026-11-02 12:30");
  assertEquals(
    chatTitle({
      name: "Pricing",
      schedule: daily,
      runs: 4,
      chatName: "{name} {date} {time} #{run}",
    }, at),
    "Pricing 2026-11-02 09:30 #5",
  );
  // What isn't one of its words stays, and an empty name is the default.
  assertEquals(chatTitle({ name: "N", schedule: daily, chatName: "{other}" }, at), "{other}");
  assertEquals(chatTitle({ name: "N", schedule: daily, chatName: "  " }, at), "N · 2026-11-02");

  const now = Date.parse(at);
  assertEquals(oftenPerDay(often, now), 288);
  assertEquals(oftenPerDay(hourly, now), 24);
  assertEquals(oftenPerDay(daily, now), undefined);
  assertEquals(
    oftenPerDay({ kind: "once", at: "2026-12-24T18:00:00.000Z", timezone: "UTC" }, now),
    undefined,
  );
});

test("how a routine stands", () => {
  const at = "2026-11-02T09:00:00.000Z";
  const daily = { kind: "daily", time: "09:00", timezone: "UTC" } as const;
  const on = { left: false, next: at, schedule: daily };
  assertEquals(standingOf(on).key, "set");
  assertEquals(standingOf({ ...on, paused: at }).key, "paused");
  assertEquals(standingOf({ left: false, schedule: daily }).key, "done");
  // One that an event starts has no next run, and is on all the same.
  const moved: Schedule = { kind: "event", on: ["card.updated"] };
  const event = { left: false, schedule: moved };
  assertEquals(standingOf(event).key, "set");
  assertEquals(standingOf({ ...event, last: { at, outcome: "waiting" } }).key, "waiting");
  assertEquals(standingOf({ ...event, last: { at, outcome: "refused" } }).key, "failing");
  assertEquals(standingOf({ ...event, last: { at, outcome: "done" } }).key, "set");
  assertEquals(standingOf({ ...on, last: { at, outcome: "failed" } }).key, "failing");
  assertEquals(standingOf({ ...on, last: { at, outcome: "sent" } }).key, "set");
  // Its maker gone outweighs everything else.
  assertEquals(standingOf({ ...on, left: true, paused: at }), {
    key: "left",
    label: "Can't run",
    tone: "destructive",
  });
});

test("the schedule picker: what it starts with, and each schedule read back into it", () => {
  const now = Date.parse("2026-11-02T08:00:00.000Z");
  const fresh = picking("Europe/Lisbon", undefined, now);
  assertEquals(givenOf(fresh), { kind: "weekdays", time: "09:00", timezone: "Europe/Lisbon" });
  // A once starts tomorrow at nine, where they are.
  assertEquals(givenOf({ ...fresh, kind: "once" }), {
    kind: "once",
    at: "2026-11-03T09:00",
    timezone: "Europe/Lisbon",
  });
  const schedules: Schedule[] = [
    { kind: "daily", time: "07:30", timezone: "UTC" },
    { kind: "weekdays", time: "09:00", timezone: "Asia/Tokyo" },
    { kind: "weekly", days: [1, 4], time: "17:00", timezone: "Europe/Lisbon" },
    { kind: "hours", every: 6 },
    { kind: "once", at: "2026-12-24T18:00:00.000Z", timezone: "America/New_York" },
    { kind: "cron", cron: "0 9 1 * *", timezone: "UTC" },
  ];
  for (const s of schedules) {
    assertEquals(normalize(givenOf(picking("UTC", s, now)), now), s, s.kind);
  }
  // Switching kinds keeps what the others had.
  const switched = { ...picking("UTC", schedules[2], now), kind: "daily" as const };
  assertEquals(givenOf(switched), { kind: "daily", time: "17:00", timezone: "Europe/Lisbon" });
});

test("the examples an empty tab offers each read as a schedule, and the paths", () => {
  for (const example of EXAMPLES) {
    normalize(givenOf({ ...picking("UTC"), ...example.when }));
  }
  assertEquals(routinePath("r 1"), "/routine/r%201");
  assertEquals(routinePath("r1", true), "/routine/r1?edit=1");
  assertEquals(routinesTab("s1"), "/space/s1?tab=routines");
  assertEquals(threadPath("t1", "s 1"), "/thread/t1?in=s%201");
  assertEquals(threadPath("t1"), "/thread/t1");
});

test("what starts a routine, in words, in the picker, and as it's saved", () => {
  const starts = [
    { type: "card.created", title: "A card is added" },
    { type: "card.updated", title: "a card changes" },
  ];
  const where = { "doc.column": "done" };
  const event = { kind: "event", on: ["card.created", "card.updated"], where } as const;
  const schedule = { ...event, on: [...event.on] };
  assertEquals(
    whenSaid(schedule, starts),
    "When: A card is added, or a card changes (only those that match)",
  );
  assertEquals(whenSaid({ kind: "event", on: ["order.paid"] }, starts), "When: order.paid");
  // The app says its events' titles once, and gives them in another language with its words.
  const restore = setWords({ "text.A card is added": "Um card novo" });
  try {
    assertEquals(eventSaid("card.created", starts), "Um card novo");
    assertEquals(
      whenSaid({ kind: "event", on: ["card.created"] }, starts),
      "When: Um card novo",
    );
  } finally {
    restore();
  }
  assertEquals(
    whenSaid({ kind: "daily", time: "09:00", timezone: "UTC" }, starts, {
      locale: "en-US",
      here: "UTC",
    }),
    "Every day at 9:00 AM",
  );
  const picked = picking("UTC", schedule);
  assertEquals([picked.kind, picked.on, JSON.parse(picked.where)], ["event", schedule.on, where]);
  assertEquals(givenOf(picked), schedule);
  assertEquals(givenOf({ ...picked, where: " " }), { kind: "event", on: schedule.on });
  assertThrows(() => givenOf({ ...picked, where: "column = done" }), Error, "isn't JSON");
  assertThrows(() => givenOf({ ...picked, where: "[1]" }), Error, "isn't JSON");
});

test("what a routine says of what started it", () => {
  const about = aboutOf({
    type: "card.updated",
    data: { _id: "c1", doc: { _id: "c1", title: "Fix\nit", n: 3, tags: ["a", 1], who: { id: 7 } } },
  });
  assertEquals(about.ref, { collection: "card", id: "c1" });
  assertEquals(
    filled("{card.title} {doc.n} {card.tags} {doc.who} {card.gone}|{board.x} {name}", about),
    'Fix it 3 a, 1 {"id":7} |{board.x} {name}',
  );
  assertEquals(filled("{doc.title}", { ...about, doc: { title: "x".repeat(500) } }).length, 300);
  assertEquals(filled("{card.title}", undefined), "{card.title}");
  // Only what's the document's own: never what every object has.
  assertEquals(filled("{doc.constructor}{doc.title.length}", about), "");
  assertEquals(
    filledIn(
      { a: "{card.n}", b: "{card.who}", c: "{card.gone}", d: ["{card.gone}", "#{doc.n}"] },
      about,
    ),
    { a: 3, b: { id: 7 }, d: ["#3"] },
  );
  assertEquals(
    chatTitle(
      { name: "Check", post: "card", schedule: { kind: "event", on: ["card.updated"] } },
      "2026-11-02T09:00:00.000Z",
      about,
    ),
    "Check · Fix it",
  );
});

test("a routine is called by its first words, without whom it asks or what's filled in", () => {
  assertEquals(nameFrom("@lead check {card.fields.site} for errors"), "Check for errors");
  assertEquals(nameFrom("{card.title}"), "Routine");
});
