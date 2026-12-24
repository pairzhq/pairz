/**
 * A page's details (`read_page` with `details`), from HTML as it's found on the web: broken, odd,
 * and written to make reading it slow.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { details } from "../lib/details.ts";
import { readable } from "../lib/readable.ts";
import { test } from "../../../testing/mod.ts";

const PAGE = new URL("https://site.test/a/b");
/** The lines under a heading (`Links`), or a first line's value (`Title`). */
const under = (html: string, name: string, robots?: string): string[] => {
  const out = details(html, PAGE, robots);
  const first = new RegExp(`^${name}: (.*)$`, "m").exec(out);
  if (first) return [first[1]];
  const at = out.search(new RegExp(`^\\[${name}(: \\d+)?\\]$`, "m"));
  return out.slice(at).split("\n\n")[0].split("\n").slice(1);
};

test("attributes are read in capitals, with any quotes or none", () => {
  assertEquals(
    under(
      `<A HREF=/x CLASS="a">One</A><a class='>' href = '/y'>Two</a><a href="/z>w">Three</a>`,
      "Links",
    ),
    [
      '- main: "One" -> https://site.test/x',
      '- main: "Two" -> https://site.test/y',
      '- main: "Three" -> https://site.test/z%3Ew',
    ],
  );
  assertEquals(under(`<HTML LANG=pt-BR>`, "Language"), ["pt-BR"]);
  assertEquals(
    under(
      `<META CONTENT='Caf&eacute; &amp;eacute; "x" &#8212; &gt; y' NAME=Description>`,
      "Description",
    ),
    ['Café &eacute; "x" — > y'],
  );
});

test("what's in comments, scripts and drawings isn't the page's", () => {
  const html = `<title>Real</title><!-- <a href="/ghost">Ghost</a> <title>No</title> -->
    <script>document.write("<a href='/js'>js</a><form>")</script><style>a{}</style>
    <noscript><img src="/pixel.gif"></noscript><template><a href="/later">Later</a></template>
    <a href="/f"><svg><title>Facebook</title><path d="M0"/></svg></a><p>Words</p>`;
  assertEquals(under(html, "Title"), ["Real"]);
  assertEquals(under(html, "Main"), ["Words"]);
  assertEquals(under(html, "Images"), []);
  assertEquals(under(html, "Links"), ['- main: "Facebook" -> https://site.test/f']);
});

test("links keep where they lead, and what's wrong with them", () => {
  const links = `<a href="../up">Up</a><a href="//cdn.test/x">Other</a><a href="#here">Here</a>
    <a href="tel:+351 21 000">Call</a><a href="mailto:a@b.test?subject=Hi">Mail</a>
    <a href="">Empty</a><a href="http://[bad">Bad</a><a href="/i"><img alt="Logo"></a>
    <a href="/l" aria-label="Menu"></a><a href="/n"></a><a name="old">Not a link</a>`;
  assertEquals(under(links, "Links"), [
    '- main: "Up" -> https://site.test/up',
    '- main: "Other" -> https://cdn.test/x',
    '- main: "Here" -> #here',
    '- main: "Call" -> tel:+351 21 000',
    '- main: "Mail" -> mailto:a@b.test?subject=Hi',
    '- main: "Empty" -> (empty)',
    '- main: "Bad" -> http://[bad (not an address)',
    '- main: "Logo" -> https://site.test/i',
    '- main: "Menu" -> https://site.test/l',
    "- main: (no words) -> https://site.test/n",
  ]);
  // The page's base moves its relative links, and its anchors too.
  assertEquals(
    under(`<base href="/shop/"><a href="x">X</a><a href="#y">Y</a><form action="send">`, "Links"),
    ['- main: "X" -> https://site.test/shop/x', '- main: "Y" -> https://site.test/shop/#y'],
  );
});

test("whether a page asks search engines not to list it", () => {
  const asks = (html: string, robots?: string) =>
    under(html, "Asks search engines not to list it", robots)[0];
  const meta = (content: string, name = "robots") => `<meta name="${name}" content="${content}">`;
  assertEquals(asks(""), "no");
  assertEquals(asks(meta("index, max-image-preview:none")), "no");
  assertEquals(asks(meta("NOINDEX,follow")), "yes (meta robots: NOINDEX,follow)");
  assertEquals(asks(meta("none", "googlebot")), "yes (meta googlebot: none)");
  assertEquals(asks("", "googlebot: noindex"), "yes (X-Robots-Tag: googlebot: noindex)");
  assertEquals(asks("", "otherbot: noindex"), "no");
  assertEquals(asks(`<!-- ${meta("noindex")} -->`, "nofollow"), "no");
});

test("a form says where it sends and what it asks for", () => {
  const html = `<form action="send.php" method=post>
    <label for=e>E-mail *</label><input id=e type=EMAIL required><label>Name <input></label>
    <input placeholder="Phone"><input aria-label="City"><textarea name=msg></textarea>
    <select name=size><option>Small<option>Large</select><input type=hidden name=token value=abc>
    <form action="/nested"><input type=checkbox id=ok><label for=ok>I agree</label>
    <input type=submit value="Send it"></form></form>
    <form></form><input type=search name=q>`;
  assertEquals(under(html, "Forms"), [
    "- POST to https://site.test/a/send.php. Fields: E-mail * (email, required); Name (text); " +
    "Phone (text, no label); City (text); msg (textarea, no label); size (select, no label); " +
    "I agree (checkbox)",
    "- GET to this page. Fields: none",
    "Fields outside any form: q (search, no label)",
  ]);
  assert(under(html, "Main").includes("Send it"));
  assert(!details(html, PAGE).includes("token"));
});

test("an image says its file and its description, or that it has none", () => {
  const html =
    `<img src="/i/a.png?v=2" alt="A &quot;fern&quot;"><img src=b.png><img src=c.png alt="">
    <img src="data:image/gif;base64,AAAA" data-src="/late.jpg" alt=Late><img src="data:image/gif,x">`;
  assertEquals(under(html, "Images"), [
    '- a.png: "A "fern""',
    "- b.png: no description",
    "- c.png: marked as decoration",
    '- late.jpg: "Late"',
    "- (in the page): no description",
  ]);
});

test("a page's parts are where a reader would say, whatever it marks", () => {
  const html = `<div><a href="tel:1">Call us</a></div>
    <header><h1>Brand</h1><nav><ul><li><a href=/a>A<li><a href=/b>B</ul></nav></header>
    <h2>News</h2><article><header>By Ana</header>Text<footer>Filed</footer></article>
    <nav><a href=/2>Next</a></nav>
    <footer>Address</footer><div>All rights reserved</div>`;
  assertEquals(under(html, "Header"), ["Call us", "# Brand", "A", "B"]);
  assertEquals(under(html, "Main"), ["## News", "By Ana", "Text", "Filed", "Next"]);
  assertEquals(under(html, "Footer"), ["Address", "All rights reserved"]);
  // A header never closed ends where the content starts.
  const open = "<header>Brand<main><p>Text</main><footer>End";
  assertEquals([under(open, "Header"), under(open, "Main"), under(open, "Footer")], [
    ["Brand"],
    ["Text"],
    ["End"],
  ]);
  assertEquals(under("Only words", "Header"), ["(none)"]);
});

test("what's never closed is read as a browser reads it", () => {
  assertEquals(under("<a href=/1>One<a href=/2>Two<p>More", "Links"), [
    '- main: "One" -> https://site.test/1',
    '- main: "Two More" -> https://site.test/2',
  ]);
  assertEquals(under("<p>Shown<!-- <p>Not", "Main"), ["Shown"]);
  assertEquals(under("<p>Shown<script>x <p>Not", "Main"), ["Shown"]);
  assertEquals(under("<p>Shown<a href=", "Main"), ["Shown"]);
  assertEquals(under("1 < 2 <3 & <> &nbsp;<p>x</ p>", "Main"), ["1 < 2 <3 & <>", "x"]);
  assertEquals(under(`<p>A<svg><path><p>B`, "Main"), ["A", "B"]);
});

test("a page with thousands of links lists the first, and says how many more there are", () => {
  const out = details(`<a href="/x">x</a>`.repeat(5000) + "<img src=a>".repeat(700), PAGE);
  assertStringIncludes(out, "[Links: 5000]");
  assertStringIncludes(out, "(4000 more aren't listed)");
  assertEquals(out.match(/^- main:/gm)!.length, 1000);
  assertStringIncludes(out, "(200 more aren't listed)");
  // A long address or description is cut, and shows that it was.
  const long = "y".repeat(5000);
  const cut = details(
    `<title>${long}</title><a href="/${long}" aria-label="${long}"></a><img src="${long}" alt="${long}">`,
    PAGE,
  );
  assert(cut.length < 3000, `${cut.length}`);
  assertStringIncludes(cut, "y…\n");
});

test("a page of 2 MB written to be slow is read in a moment", () => {
  const fill = (piece: string, bytes = 2_000_000) => piece.repeat(Math.floor(bytes / piece.length));
  const twice = (open: string, close: string) => fill(open, 1e6) + fill(close, 1e6);
  const pages: Record<string, string> = {
    "angles": fill("<"),
    "tags that never end": fill("<a "),
    "tags with one end": fill("<nav ") + ">",
    "comments never closed": fill("<!--"),
    "CDATA never closed": fill("<![CDATA["),
    "titles never closed": fill("<title>"),
    "heads never closed": fill("<head "),
    "scripts never closed": fill("<script>"),
    "links never closed": fill("<a href=x>"),
    "links": fill("<a href=x>y</a>"),
    "ends never ended": "<main><a href=x>" + fill("</a "),
    "main never closed": fill("<main>"),
    "nested navigation": twice("<nav>", "</nav>"),
    "nested forms": twice("<form>", "</form>"),
    "nested templates": twice("<template>", "</template>"),
    "ends of what isn't open": twice("<section>", "</nav></header>"),
    "headers": fill("<header>x</header>y"),
    "labels": fill("<label for=a>x</label><input id=a>"),
    "quotes never closed": fill(`<a b='"`),
    "attributes": "<a " + fill("a=b ") + ">",
    "a huge attribute": `<a href="${fill("x")}">y</a><img src="${fill("/", 1e6)}">`,
    "spaces in a tag": "<a href" + fill(" ") + ">",
    "a huge base": `<base href="${fill("x", 1e6)}">` + fill("<a href=y>z</a>", 1e6),
    "a long base": `<base href="/${fill("x", 1900)}">` + fill("<a href=y>z</a>"),
    "an entity never ended": "&" + fill("a"),
    "blank lines": fill(" \n"),
  };
  for (const [name, html] of Object.entries(pages)) {
    for (const read of [details, readable]) {
      const from = performance.now();
      read(html, PAGE);
      // Under a second each here; what this catches takes minutes.
      const took = performance.now() - from;
      assert(took < 10_000, `${read.name}, ${name}: ${took.toFixed(0)} ms`);
    }
  }
});
