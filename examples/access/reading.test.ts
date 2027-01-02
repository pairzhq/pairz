/**
 * What reaches someone says by itself whether it might (`world.ts`'s marks): everything there is,
 * asked in every way there is from outside and from the app's own code, by everyone. The REST API
 * and its streams, named queries, files, agents' tools and what agents are sent.
 */
import { assertEquals } from "@std/assert";
import type { Actor, CollectionDef, Feature } from "../../runtime/mod.ts";
import { test, TEST_ACTOR } from "../../testing/mod.ts";
import {
  alsoReads,
  contact,
  features,
  keyOf,
  LISTS,
  mark,
  marksIn,
  may,
  mayRead,
  north,
  open,
  PEOPLE,
  person,
  prompts,
  PUBLIC,
} from "./world.ts";

/** Who reads, and the marks that may reach them. A key of Alpha's reads what Alpha sees. */
const keys = ["alpha", "both", "org", "nohr", "open", "orgalpha", "spaceofalpha"];
const READERS: [string, Actor, (mark: string) => boolean][] = [
  ...["al", "ha", "nia", "gus", "rae", "out"].map((id): [
    string,
    Actor,
    (mark: string) => boolean,
  ] => [
    id,
    person(id),
    (mark) => may(id, mark),
  ]),
  ["a key of who runs the org", keyOf("own", "edit"), (mark) => keys.includes(mark)],
  ["a contact", contact("c1"), () => false],
  ["the public", PUBLIC, () => false],
];
const names = Object.keys(LISTS);
const all = features as Feature[];
const collections = new Map(
  all.flatMap((f) => Object.entries((f.collections ?? {}) as Record<string, CollectionDef>)),
);

const asking = (actor: Actor, path: string, more: HeadersInit = {}, signal?: AbortSignal) =>
  new Request(`http://localhost${path}`, {
    headers: { [TEST_ACTOR]: JSON.stringify(actor), ...more },
    ...(signal ? { signal } : {}),
  });

/** What a query may be asked with: everything of one list's things. */
function paramsFor(collection: string, name: string): Record<string, unknown> {
  const [space] = LISTS[name].filter((one) => !/^[*-]/.test(one));
  const at = LISTS[name].length === 1 ? LISTS[name][0] : `thread:t-${name}`;
  const ids: Record<string, string> = {
    thread: "t",
    message: "m",
    file: "f",
    memory: "mem",
    document: "d",
    workflow: "w",
    card: "c",
    routine: "r",
    skill: "s",
    agent: "a",
    mcpServer: "mcp",
  };
  return {
    in: at,
    id: `${ids[collection]}-${name}`,
    ...Object.fromEntries(Object.entries(ids).map(([kind, id]) => [kind, `${id}-${name}`])),
    cards: names.map((one) => `c-${one}`),
    lists: Object.values(LISTS),
    names: [`a-${name}`],
    spaces: [space ?? "hr"],
    search: "apples",
    typed: "card",
    lineage: true,
    limit: 200,
  };
}

test("nobody reads, by any query, collection or file, what isn't for them", async () => {
  const runtime = await open();
  const leaks = new Set<string>();
  const sees = new Map<string, Set<string>>();
  for (const [who, actor, might] of READERS) {
    const heard = (how: string, answer: unknown) => {
      for (const one of marksIn(answer)) {
        if (!might(one)) leaks.add(`${who} sees ${one} by ${how}`);
        else (sees.get(who) ?? sees.set(who, new Set()).get(who)!).add(one);
      }
    };
    for (const [on, def] of collections) {
      const path = `/api/collections/${on}?limit=1000`;
      heard(`GET ${on}`, await (await runtime.fetch(asking(actor, path))).text());
      heard(`find ${on}`, await runtime.call("x.find", { on }, { actor }).catch(String));
      for (
        const [query, { input }] of Object.entries(def.queries ?? {}) as [string, {
          input?: { properties?: object };
        }][]
      ) {
        // By each thing that isn't theirs, and one that is.
        for (const name of names.filter((name) => name === "open" || !might(name))) {
          const given = paramsFor(on, name);
          const params = !input?.properties ? given : Object.fromEntries(
            Object.entries(given).filter(([key]) => Object.hasOwn(input.properties!, key)),
          );
          const answer = await runtime.query(`${on}.${query}`, params, { actor })
            .catch((error) => ({ ...error, said: String(error) }));
          heard(`${on}.${query}`, answer);
        }
      }
    }
    for (const name of names) {
      const answer = await runtime.fetch(asking(actor, `/files/f-${name}`));
      await answer.body?.cancel();
      if ((answer.status === 200) !== might(name)) leaks.add(`${who} and the file of ${name}`);
    }
  }
  assertEquals([...leaks], []);
  // And what's for them, they find: it isn't all refused.
  for (const [id] of READERS.filter(([id]) => PEOPLE[id])) {
    assertEquals(
      [...sees.get(id) ?? []].filter((one) => LISTS[one]).sort(),
      names.filter((name) => mayRead(id, LISTS[name])).sort(),
      id,
    );
  }
  await runtime.close();
});

test("what's followed as it changes says nothing of what isn't for who follows it", async () => {
  const runtime = await open();
  const own = { actor: person("own") };
  const follow = async (actor: Actor, path: string) => {
    const stop = new AbortController();
    const answer = await runtime.fetch(
      asking(actor, path, { accept: "text/event-stream" }, stop.signal),
    );
    const heard = { text: "", stop: () => stop.abort() };
    (async () => {
      for await (const part of answer.body!.pipeThrough(new TextDecoderStream())) {
        heard.text += part;
      }
    })().catch(() => {});
    return heard;
  };
  const paths = [
    "events",
    ...["document", "thread", "message", "card"].map((c) => `collections/${c}`),
  ];
  const followed = await Promise.all(
    ["own", "al", "be", "gus", "nia", "ha", "vi", "rae", "out", "gone"].flatMap((id) =>
      paths.map(async (path) => ({ id, path, heard: await follow(person(id), `/api/${path}`) }))
    ),
  );
  const quiet = async () => {
    await runtime.idle();
    await new Promise((resolve) => setTimeout(resolve, 200));
  };
  for (const name of names) {
    await runtime.call("document.save", {
      document: `d-${name}`,
      base: 1,
      text: `${mark(name)} again`,
    }, own);
    await runtime.call("chat.rename", { thread: `t-${name}`, title: `${mark(name)} too` }, own);
    await runtime.call("card.update", { card: `c-${name}`, title: `${mark(name)} two` }, own);
  }
  await quiet();
  const leaks = () =>
    followed.flatMap(({ id, path, heard }) =>
      marksIn(heard.text).filter((one) => !may(id, one)).map((one) => `${id} ${path} ${one}`)
    );
  assertEquals(leaks(), []);
  assertEquals(marksIn(followed.find(({ id }) => id === "al")!.heard.text).length > 5, true);

  // Someone leaves, and something's taken off a space, while they follow: they hear no more of it.
  const people = { kind: "person", id: "vi" };
  await runtime.call("member.remove", { space: "alpha", member: people }, { actor: person("al") });
  await runtime.call("seen.set", { on: "thread", id: "t-both", in: ["alpha"] }, {
    actor: person("two"),
  });
  await runtime.call("document.save", { document: "d-alpha", base: 2, text: "after Vi" }, own);
  await runtime.call("chat.rename", { thread: "t-both", title: "after Beta" }, own);
  await quiet();
  for (const { id, path, heard } of followed) {
    if (id === "vi") assertEquals(heard.text.includes("after Vi"), false);
    if (id === "be") assertEquals(heard.text.includes("after Beta"), false);
    if (id === "al" && path.endsWith("document")) {
      assertEquals(heard.text.includes("after Vi"), true);
    }
    heard.stop();
  }
  await runtime.close();
});

/** Where agents work, and what list that is. */
const PLACES: Record<string, string> = {
  alpha: "alpha",
  hr: "hr",
  "*": "org",
  "*guests": "open",
  "thread:t-both": "both",
  "personal:ha": "has",
};
/** Whether work for someone, where `at` sees it, may say what has a mark. */
function mightSay(id: string, at: string[], one: string): boolean {
  if (!may(id, one)) return false;
  // Who's where isn't content: as far as its person reaches.
  if (one.startsWith("spaceof")) return true;
  const list = LISTS[one];
  return list[0] === `personal:${id}` || at[0] === `personal:${id}` || alsoReads(at, list);
}

test("an agent reads and says only what everyone where it works sees", async () => {
  const runtime = await open();
  const leaks = new Set<string>();
  const tools = ["list_conversations", "read_conversation", "recall", "list_routines"]
    .concat("list_documents", "read_document", "list_workflows", "read_workflow");
  for (const id of ["al", "ha", "gus"]) {
    for (const [place, name] of Object.entries(PLACES)) {
      const at = LISTS[name];
      if (!mayRead(id, at)) continue;
      const actor = north(id, place, `t-${name}`);
      for (const tool of tools) {
        // Without a word of which, or naming one thing of each list it mustn't tell of.
        const named = /^read/.test(tool) ? names.filter((one) => !mightSay(id, at, one)) : ["hr"];
        for (const other of named) {
          const space = LISTS[other][0];
          for (const where of [{}, ...(/^[a-z]/.test(space) ? [{ in: space }] : [])]) {
            const input = {
              ...where,
              ...(tool === "recall" ? { query: "apples" } : {}),
              ...(tool === "read_conversation" ? { conversation: `t-${other}` } : {}),
              ...(tool === "read_document" ? { document: `d-${other}` } : {}),
              ...(tool === "read_workflow" ? { workflow: `w-${other}` } : {}),
            };
            const said = await runtime.call("x.tool", { name: tool, input }, { actor })
              .catch((error) => ({ ...error, said: String(error) }));
            for (const one of marksIn(said)) {
              if (!mightSay(id, at, one)) leaks.add(`${tool} for ${id} at ${place} says ${one}`);
            }
          }
        }
      }
    }
  }
  assertEquals([...leaks], []);
  await runtime.close();
});

test("what an agent is sent holds only what everyone where it works sees", async () => {
  const leaks = new Set<string>();
  // (A conversation each: what its agent was told for someone stays there, told.)
  for (const id of ["al", "ha", "gus"]) {
    const runtime = await open();
    for (const name of Object.values(PLACES)) {
      const at = LISTS[name];
      if (!mayRead(id, at) || (name === "open" && id === "gus")) continue;
      prompts.length = 0;
      await runtime.call("chat.send", {
        thread: `t-${name}`,
        text: "What do we know about apples?",
        to: ["north"],
      }, { actor: person(id) });
      await runtime.idle();
      // The names of agents that work there aren't told: what it works with is as its members see it.
      const sent = JSON.stringify(prompts).replaceAll(/- a-\w+: zq\w+qz/g, "");
      assertEquals(
        sent.includes(mark(name)),
        true,
        `${id} in ${name}: an agent was sent something`,
      );
      for (const one of marksIn(sent)) {
        if (!mightSay(id, at, one)) leaks.add(`for ${id} in ${name}: ${one}`);
      }
    }
    await runtime.close();
  }
  assertEquals([...leaks], []);
});
