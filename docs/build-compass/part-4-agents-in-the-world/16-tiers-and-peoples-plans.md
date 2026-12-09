---
title: "Chapter 16: Tiers, and people's plans"
description: "Agents stop naming models: a tier gives each kind of work its model, chosen by the org, a space, a conversation or a person, and people's own AI plans run it before the app's key. Pairz's team, tiers and accounts, with production Compass's four tiers on OpenAI's models."
section: Build Compass
order: 160
status: stable
---

# Chapter 16: Tiers, and people's plans

> Part 4 · Code: `chapter-16` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [agents on people's plans](../../guides/agents-on-peoples-plans.md#a-tiers-models-on-peoples-plans),
> [tiers](../../reference/features/tiers.md), [team](../../reference/features/team.md),
> [accounts](../../reference/features/accounts.md), [models](../../reference/features/models.md)

## The pain

So far, each agent's model is fixed in the app's settings. A quick question costs as much as a hard
one, and only a developer can change that. Meanwhile, many people already pay for an AI plan of
their own, ChatGPT among them, and the app's key pays again for the same work.

## The problem

You want people to choose how hard the agents think, by what the work needs: the org's owners for
the org, a space's managers for a space, anyone for a conversation. Each agent should do a kind of
work, and a tier should say which model does each kind. A person's own plan should run the tier's
model first, before the app's key. And none of it should touch the offline loop: the tests, and a
keyless run, should work as before.

## The request

```text
Read node_modules/pairz/AGENTS.md, the guide agents-on-peoples-plans.md (A tier's models on
people's plans), and the feature pages tiers, tiers-web, team, team-web, accounts, accounts-web
and models (`models.check`). Add `@pairz/team` (`team`: agents people make, and
`propose_agent`; `tiers`) and `accounts` (a person's ChatGPT plan), with their web front ends.
Give the team production Compass's four tiers on OpenAI's models alone (each agent's kind of
work, model and effort), its kinds of work and its measured typical message. Without OpenAI's
key, every tier gives each agent its own alias. Give the agents `propose_agent` and the
charter's "A new teammate". Test with `models.check` what each agent's chain would try, with and
without a plan.
```

A **tier** is a named set of model choices, one for each kind of work. A **plan** is a person's own
AI subscription, connected to the app. A **chain** is the list of models, and ways to run them, an
agent's call tries in order.

## The solution

The files that change: `git diff chapter-15 chapter-16`.

### Four tiers

`features/compass/lib/tiers.ts` holds production Compass's tiers, trimmed to OpenAI's models:

```ts
export const TIERS: Record<string, Tier> = {
  everyday: {
    title: "Everyday",
    description: "Quick answers, routine work and plenty of it.",
    order: 10,
    agents: {
      north: ["gpt-6-luna", "low"],
      east: ["gpt-6-luna", "medium"],
      south: ["gpt-6-luna", "high"],
      west: ["gpt-6-luna", "xhigh"],
    },
  },
```

Advanced, Expert and Frontier follow, on stronger models. In each, North thinks least and West most.
Then the function the settings call:

```ts
/**
 * The tiers as the tiers feature takes them. With OpenAI's key, each kind's model on OpenAI. Without
 * it, each agent's own model alias, which app.ts sets to the offline model: every tier is offline,
 * and still there to be chosen.
 */
export function tiersOf(openai: boolean) {
  return Object.fromEntries(
    Object.entries(TIERS).map(([name, { agents, ...tier }]) => [
      name,
      {
        ...tier,
        agents: Object.fromEntries(
          Object.entries(agents).map(([agent, [model, effort]]) => [
            agent,
            openai ? { model: `openai/${model}`, effort, maxTokens: TOKENS } : agent,
          ]),
        ),
      },
    ]),
  );
}
```

- **It's in `lib/`, not `resources/`.** The tiers depend on the key, and a file in `resources/` is a
  fixed declaration. `app.ts` computes them, as it computes the aliases.
- **One provider means two things given up,** said in the file's comment. Production puts South on a
  different maker's model from East and West, whose work it checks, so it doesn't share their blind
  spots; with OpenAI alone, South takes the tier's model. And production's fallbacks, one model per
  maker for people's plans, aren't needed: the tier's own models are the ones a ChatGPT plan runs.

Two resource files are fixed data, so they're declarations:
`features/compass/resources/tierKinds.ts` names the kinds of work as people read them (Decides,
Builds, Checks, Untangles), and `resources/typicalMessage.ts` holds what one message of a person's
takes of each agent, measured from production Compass's own use. The tiers feature prices a typical
message at each tier's models, so people choose by what a message costs.

### Why each tier names the alias without a key

This is the chapter's design decision, and worth reviewing. Once an app has tiers, a tier always
applies: the conversation's, the person's own default, the space's, the org's, the plan's, and
otherwise the first. Each turn, chat asks the tiers which model each agent thinks with. An agent's
own `model` is no longer used where a tier names one.

Production's tiers, without any key, name the offline model directly. Here, that would break every
test so far: the kit puts North on a script by pointing the `north` alias at it, and a tier that
names the offline model would go around the alias. So, without a key, each tier gives each agent its
own alias, which `app.ts` sets to the offline model, as it has since chapter 1. The tiers still show
and can be chosen offline, and the kit and every older test are unchanged.

With a key, there's one change in behaviour: until someone picks a tier, the team runs on the first,
**Everyday**. Before this chapter, North ran on its alias's model, which was Advanced's.

### Composed, and configured

`package.json` adds `@pairz/team`, at Pairz's range, and `package-lock.json` with it. `app.ts` adds
`accounts`, `team` and `tiers` after `devSignIn`, in production's order, and the settings feature
gives the tiers and, when it's set, the key that seals people's sign-ins at rest:

```ts
// The team's model tiers, as the key allows (features/compass/lib/tiers.ts).
tiers: tiersOf(!!openai),
...(settings.accountsKey ? { accounts: { key: settings.accountsKey } } : {}),
```

`server.ts` reads `ACCOUNTS_KEY`, and `.env.example` names it. The store is in memory until Part 5,
so nothing is kept at rest yet; the setting is in place for when it is.

`front.ts` adds `teamWeb` and `tiersWeb` after `chatChannels`, and `accountsWeb` after
`computersWeb`. The team's tools gain `propose_agent`, the team feature's, after chat's three:

```ts
// Proposing an agent for a recurring job: the person says yes or no (team's).
"propose_agent",
```

and the charter gains production's paragraph on it:

```text
**A new teammate** (`propose_agent`): when a job keeps coming back that a specialist would do
better (the same kind of research every week, a client's numbers), or when someone asks for one,
propose an agent for it: a name, what it does, its instructions, its kind of work. The person you
work for says yes or no; never for a one-off.
```

The project's `AGENTS.md` gains one clause: with a key, the team thinks with the tier in force.

### The tests

`tests/16-tiers.test.ts` asks the tiers which chain each agent would use, and `models.check` what
that chain would try for someone with given plans. Nothing calls a model:

```ts
const chain = async (agent: string) =>
  (await runtime.call<{ model: ModelRef }>("tiers.model", { agent, space })).model;
const tried = async (agent: string, plans: string[] = []) =>
  runtime.call<string[]>("models.check", {
    model: { model: await chain(agent), harnesses: plans },
    port: "llm",
  });
```

The first test has OpenAI's key, a test one that's never used, so the tiers name OpenAI's models:

```ts
// Without a plan, on the app's key. With her ChatGPT, and Codex signed in on her computer, the
// same model on her plans first, in their order, then the app's key.
assert.deepEqual(await tried("north"), ["openai/gpt-6-luna"]);
assert.deepEqual(await tried("north", ["chatgpt", "codex-plan"]), [
  "chatgpt/gpt-6-luna",
  "codex-plan/gpt-6-luna",
  "openai/gpt-6-luna",
]);
```

Then Ana, the org's owner, picks Expert for the org, and each agent's chain is its Expert model; and
Bruno, a member, is refused when he tries to pick for the org:

```ts
// Bruno, a member, may not choose for the org.
await assert.rejects(
  runtime.call("tiers.choose", { tier: "frontier" }, { actor: bruno }),
  /Only the org's owners and admins/,
);
```

The second test has no key: each agent's chain is its own alias, and no plan serves the offline
model:

```ts
// Each tier gives each agent its alias, which app.ts sets to the offline model (the test's
// script, for North), whatever plans a person has.
assert.deepEqual(await Promise.all(TEAM.map(chain)), TEAM);
for (const agent of ["east", "south", "west"]) {
  assert.deepEqual(await tried(agent, ["chatgpt"]), ["fake/echo"]);
}
```

### What Pairz guarantees

- **Agents hold no models; a tier does.** Each turn, chat asks the tiers for each agent's chain,
  with the tier in force where it runs. A change applies from each conversation's next reply.
- **Who may choose is Pairz's rule.** `tiers.choose` is in person only: the org's tier by its owners
  and admins, a space's by its managers, a conversation's by anyone in it, a person's own default by
  them.
- **People's own plans pay first.** A turn's chain goes with the plans the person has connected:
  their ChatGPT, through `accounts`, on the server; or a plan's command-line tool signed in on a
  computer of theirs (chapter 15). Each model runs on their plans that serve it, in order, then on
  the app's key. `models.check` answers what a chain would try, without calling anything.
- **A plan is one person's.** Only they connect it, and only agents working for them use it. Its
  sign-in is sealed with `accounts.key` when set, and never in an event or a View.
- **The tiers are checked at start.** A wrong model in any tier, or an effort it doesn't take, stops
  the runtime, as the aliases did since chapter 1.

## Review it

1. **Model choices are settings, made in `app.ts` from the keys** (AGENTS.md: "Settings are
   resources, not code… Agents name a model alias that the app sets"). `tiersOf(!!openai)` sits
   beside `modelsOf`; the agents still name aliases.
2. **Fixed product data in resources, computed settings in `lib/`** (the-compiler.md: "The files and
   their names"). `tierKinds.ts` and `typicalMessage.ts` are resource files; `TIERS` and `tiersOf`
   aren't declarations.
3. **Feature order is production's** (AGENTS.md, "How Pairz works"): `accounts`, `team`, `tiers`
   before `computers` and `webTools`, and the front ends likewise.
4. **What an agent is told is true.** `propose_agent` in the tools and "A new teammate" in the
   charter, in the same commit as `team`.
5. **Secrets are settings from the environment** (AGENTS.md: "Keys stay in code"). `accountsKey`
   from `ACCOUNTS_KEY`, passed only when set.
6. **Tests use a key's name, never a call** (AGENTS.md, "Test without an API key"): `tiers.model`
   and `models.check` read configuration and call nothing. Names match the `.d.ts`, not memory:
   `tiers.model { agent, space }`, `models.check { model: { model, harnesses }, port }`,
   `modelChoice.agent`, `tiers.choose { tier, space? }`.

## Check it works

```sh
npm run check
```

The chapter's two tests:

```text
✔ each agent thinks with its tier's model; a person's own plan runs it first (177.745708ms)
✔ without a key, every tier is offline: each agent thinks with its own alias (45.269917ms)
```

On the tag, that's 32 tests passing.

For real, with no key (`COMPASS_OWNERS=ana npm run dev`), over REST with Ana's session:

```text
$ GET /api/queries/modelChoice.offered {"space":"personal:ana"}
now: {"tier":"everyday","by":"plan"}
  everyday  Everyday  Quick answers, routine work and plenty of it.
  advanced  Advanced  Real projects: writing, analysis and building things.
  expert    Expert    Hard problems, long tasks and decisions that matter.
  frontier  Frontier  The hardest, most consequential work.
  (each kind's model: fake/echo, price null)
$ POST /api/actions/tiers.choose {"tier":"advanced","space":"personal:ana"}
{"tier":"advanced"}
$ GET /api/queries/modelChoice.agent {"agent":"north","space":"personal:ana"}
{"kind":"north","kindTitle":"Decides","tier":"advanced","tierTitle":"Advanced","by":"space","model":{"id":"fake/echo","name":"echo","price":null}}
$ POST /api/actions/chat.send {"in":"personal:ana","text":"Hi North."}
ana: Hi North.
north: You said: ana: Hi North.
```

In the browser, Ana, an owner, gets a welcome of three steps now. The second, from `tiersWeb`, asks
"How hard should your agents think?" with the four tiers, each "Priced as each model is": the
offline model has no price. The composer has a tier menu beside the agent, and anyone can switch a
conversation's tier there. Someone who isn't in the org gets one welcome step, and Everyday.

The Your AI page, `/accounts`, lists five plans to connect: Claude, ChatGPT, Grok, Google AI and
Cursor. ChatGPT is `accounts`', on the server. The others came with chapter 15's computers, each
through its command-line tool signed in on a person's computer. The tiers here name only OpenAI's
models, so as shipped only ChatGPT, Codex and Cursor can run them; an org that puts another maker's
model in its tiers can run it on members' plans. Connecting ChatGPT needs a ChatGPT account, and
wasn't done for this chapter.

The org's own page, with its tier editor, comes with `@pairz/directory` in chapter 18, as the
brief's does. Until then, people choose tiers in the welcome, the composer and a space's settings.

## What this unlocks

- **Cost by choice.** People pick how hard the agents think, from Everyday to Frontier, where the
  work is.
- **Plans people already pay for.** A connected ChatGPT runs the tier's model before the app's key.
- **Agents people make.** `propose_agent` suggests a teammate for a recurring job, and the person
  says yes or no.
- **Part 4, done.** The agents look things up, work on a real machine with your yes, and think with
  the models people choose.

## Your challenge

Make the choice the other way: tiers that name the offline model directly without a key, as
production's do. Ask your agent for it, and review what else it has to change: which tests break,
and why does the kit then have to know the tiers' names? Weigh that against this chapter's choice,
then decide which you'd keep.

Next, Part 5: many people, shipped.
