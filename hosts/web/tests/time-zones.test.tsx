/**
 * Two kinds of time, each shown as what it is. An instant has its zone (`Z`, `-03:00`): a detail
 * says it in words ("5 minutes ago"), and the app's zone says its clock time. A day-time has none
 * (`2026-11-16 14:30:05`, as `DateTimePicker` and `nowIn` write it): it's shown as written, the
 * same whatever the page's or the app's zone, so changing the zone setting never moves it.
 */
import { assert, assertEquals, assertMatch, assertStringIncludes } from "@std/assert";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import { DetailValue } from "../toolkit/detail-value.tsx";
import { formatPattern, nowIn } from "../toolkit/dates.ts";

const html = (value: string) =>
  renderToStaticMarkup(<DetailValue value={value} />).replace(/<style[\s\S]*?<\/style>/g, "");

test("a detail shows a day-time as written, and an instant as when it happened", () => {
  const written = html("2026-11-16 14:30:05");
  assertStringIncludes(
    written,
    '<time dateTime="2026-11-16T14:30:05" class="pairz-value-day-time">',
  );
  assertMatch(written, /Nov 16, 2026.*2:30:05/);
  // The same with a `T`, and to the minute.
  assertMatch(html("2026-11-16T14:30"), /dateTime="2026-11-16T14:30"[^>]*>Nov 16, 2026.*2:30\D/);
  // An instant: its zone says when, so it's said in words, the moment in the title.
  for (const instant of ["2026-11-16T17:30:05Z", "2026-11-16T14:30:05-03:00"]) {
    const said = html(instant);
    assertStringIncludes(said, '<span class="pairz-value-time"><time class="pairz-time"');
    assertStringIncludes(said, 'dateTime="2026-11-16T17:30:05.000Z"');
    assert(!said.includes("pairz-value-day-time"));
  }
});

test("an instant read on the app's clock is a day-time: the zone moves it, as it should", () => {
  const at = new Date("2026-11-16T17:30:05Z");
  const saoPaulo = nowIn("America/Sao_Paulo", 1, at, true);
  const lisbon = nowIn("Europe/Lisbon", 1, at, true);
  assertEquals([saoPaulo, lisbon], ["2026-11-16 14:30:05", "2026-11-16 17:30:05"]);
  assertEquals(formatPattern(saoPaulo, "dd/MM/yyyy HH:mm:ss"), "16/11/2026 14:30:05");
});
