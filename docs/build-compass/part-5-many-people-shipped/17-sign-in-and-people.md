---
title: "Chapter 17: Sign-in and people"
description: "People sign in with a code mailed to them, their first sign-in making their account, with Google where the app has a client, and by name on this machine only. Ana signs up, invites Bruno to Launch by his address, and he reads its board only once he accepts."
section: Build Compass
order: 170
status: stable
---

# Chapter 17: Sign-in and people

> Part 5 · Code: `chapter-17` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [signing in](../../guides/serving-on-the-web.md#signing-in),
> [email sign-in](../../reference/plugins/email-sign-in.md),
> [email](../../reference/plugins/email.md),
> [Google sign-in](../../reference/plugins/google-sign-in.md),
> [spaces](../../reference/plugins/spaces.md)

## The pain

Until now, anyone could be anyone: you typed a name, on your own machine. Real people need real
accounts. Sign-in is where apps written in a hurry go wrong: a session cookie made by hand, a reset
link that never expires, a code printed to a log on a public server. And adding someone to a space
by their id assumes they already have an account.

## The problem

You want people to sign in with a code mailed to them, the first time making their account, and with
Google where the app has a client. Signing in by name should work on this machine only. In
development, mail should never leave the machine, yet be easy to read. And people should join a
space by invitation, by their address, before or after they have an account, and see nothing of it
until they accept.

## The request

```text
Read node_modules/pairz/AGENTS.md ("Online: devSignIn is for this machine only"; "A sign-in
page"), serving-on-the-web.md (Signing in), and the email-sign-in, email, google-sign-in and
spaces pages (invitations). Let people sign in with a code mailed to them (their first sign-in
makes their account), with Google where the app has a client, and by name on this machine only,
in a `signIns(settings)` the host adds beside `plugins()`. Without a mail service, keep each
message as a file to open. Test that Ana signs up with a
mailed code, invites Bruno to Launch, and he reads its board only once he accepts.
```

## The solution

Five files change: `git diff chapter-16 chapter-17`.

### How people sign in

`app.ts` gains two settings, `email` and `google`, and a function of its own that returns how people
sign in:

```ts
/**
 * How people sign in: with a code mailed to them (or a password), making their account the first
 * time; with Google, where the app has a client; and by name on this machine alone. Mail and its
 * links need to know where the app is (`links`). The host adds them where people sign in: Google's
 * needs a client and mail its links, so they aren't in `plugins()`, whose list settings don't
 * change.
 */
export function signIns(settings: Settings): Plugin[] {
  const here = !settings.links || loopback(new URL(settings.links.origin).hostname);
  const mail = settings.email;
  return [
    ...(here ? [devSignIn] : []),
    ...(settings.links && mail ? [email, emailSignIn] : []),
    ...(settings.google ? [googleSignIn] : []),
    definePlugin({
      name: "compass-sign-in",
      resources: {
        ...(settings.links && mail
          ? {
            email: mail.resend ? { adapter: "resend", apiKey: mail.resend, from: mail.from } : {
              adapter: "capture",
              from: mail.from,
              ...(mail.directory ? { capture: { directory: mail.directory } } : {}),
            },
            emailSignIn: { app: "Compass", signUp: true, signInByCode: true },
          }
          : {}),
        ...(settings.google ? { google: { clientId: settings.google } } : {}),
      },
    }),
  ];
}
```

- **Dev sign-in only on this machine.** `loopback` says whether the app's address is this machine's.
- **Mail through Resend with its key, else captured.** Without a key, Pairz's `capture` adapter
  keeps each message as an `.eml` file in a folder, to open on this machine. Nothing is sent.
- **Sign-up by code.** `emailSignIn`'s settings let a first sign-in make the account, and sign in by
  a code instead of a password.
- **The host adds them, not `plugins()`.** Google's sign-in won't start without a client id, and
  mail sign-in won't start without `links`, so they can't be in `plugins()`, whose list settings
  don't change. `devSignIn` leaves `plugins()` too: it's only in `signIns`.

<!-- rc.89: if a plugin that misses a setting starts with that part off, sign-in may move back into plugins(); rewrite this bullet and the server excerpt below. -->

`server.ts` builds its settings once, and lists both:

```ts
plugins: [
  ...plugins(settings),
  // How people sign in here: the host's to say (app.ts's `signIns`).
  ...signIns(settings),
```

The settings carry the mail settings (Resend's key, the sender, `.data/mail` as the folder) and
Google's client id, from the environment, and `.gitignore` adds `.data/`. The test kit adds
`...signIns(settings)` the same way, and chapter 18's directory will too. The project's AGENTS.md
says it in one line: "settings change its resources, never its list. Hosts add `signIns(settings)`."

There's no sign-in code of Compass's own: no route, no session cookie, no page. The sign-in page is
Pairz's, and shows the ways the app has.

### The test

`tests/17-sign-in.test.ts` goes through the routes a page uses, with sessions by cookie, and reads
the mail with `captureEmail()`, registered in place of the app's `capture` adapter:

```ts
// The mail the app sends, captured (Pairz's capture adapter, in place of the app's own).
const inbox = captureEmail();
const mailbox = definePlugin({ name: "test-mail", adapters: { email: { capture: inbox } } });
```

```ts
/** Signs in as the page does, with the code mailed to `address`: the session's cookie. */
async function signIn(address: string, name: string) {
  inbox.clear();
  assert.equal((await send("/signin/email/code", { email: address })).status, 200);
  const code = /\n(\d{6})\n/.exec(inbox.messages.at(-1)?.text ?? "")?.[1];
  const entered = await send("/signin/email/enter", { email: address, code, name });
  assert.equal(entered.status, 200);
  return entered.headers.get("set-cookie")!.split(";")[0];
}
```

Ana signs up, makes Launch, its board and a card, then invites Bruno by his address:

```ts
// She invites Bruno by his address, as an editor: it waits for him, under that address.
const invited = await call(ana, "invitation.send", {
  space: made.space,
  email: "bruno@example.com",
  role: "editor",
});
assert.equal(invited.status, 200);

// Bruno signs in: the invitation is his to answer, and Launch isn't his yet.
const bruno = await signIn("bruno@example.com", "Bruno");
```

```ts
assert.deepEqual(await cards(), []);
const accepted = await call(bruno, "invitation.accept", {
  invitation: invited.body.invitation,
});
assert.equal(accepted.status, 200);
assert.deepEqual(await cards(), ["Write the launch post"]);
```

This is what chapter 1's kit did by hand: a person can't seat another person, so people join by
invitation.

### What Pairz guarantees

- **No sign-in code of the app's.** One route mails a six-digit code; another takes it, makes the
  account the first time, and starts a session with a cookie the runtime names and sets.
- **A code in a log is a way in, so it's never allowed online.** Captured mail, mail to the console
  and dev sign-in are refused where the app's address is public.
- **Invitations wait for the address.** Whoever signs in with that address sees the invitation and
  accepts it, in person. Until then, the rules give them nothing of the space.
- **A person's id is opaque** (`email:…`). Names and addresses are fields, never ids.

## Review it

1. **No sign-in route or session cookie of the app's** (AGENTS.md, "A sign-in page": Pairz's own;
   don't write a sign-in route or a session cookie).
2. **`devSignIn` only on this machine** (AGENTS.md: "Online: devSignIn is for this machine only").
3. **Settings from the environment, in the host, and the list doesn't change** (AGENTS.md: "Settings
   are resources, not code"). Resend's key and Google's client reach `app.ts` as settings; sign-in
   is added by the host, `...signIns(settings)`, never by `plugins()`.
4. **Mail in development is captured, never sent** (AGENTS.md: "Open development mail as files"),
   and tests read it with `captureEmail()` (AGENTS.md: "Mail in tests").
5. **Membership through invitations, not seating** (spaces: "People join by invitation"). Names
   match the reference and the `.d.ts`, not memory: `invitation.send { space, email, role }`,
   `invitation.accept { invitation }`, `/signin/email/code`, `/signin/email/enter`.

## Check it works

```sh
npm run check
```

The new test, and the totals:

```text
✔ Ana signs up with a mailed code and invites Bruno; he reads Launch once he accepts (193.717291ms)
ℹ tests 33
ℹ pass 33
ℹ fail 0
```

In the browser (`npm run dev`, mail saved to `.data/mail`), the sign-in page offers an email and
password, "Email me a code instead", "Create an account", and "Sign in by name instead". A scripted
run of each person signing in by code, reading the code from the newest `.eml` file:

```text
Ana: mail saved as .data/mail/1c5ae086-….eml, subject "855532 is your code to sign in to Compass"
Ana: the code screen's inputs [["text","","000000","Six-digit code","one-time-code"]]
Ana: signed in: … | SPACES | Personal | general | Add channel | All channels | New space
Ana: Launch made, Bruno invited: {"invitation":"0fa54aea-…|bruno@example.com"}
Bruno: mail saved as .data/mail/54940304-….eml, subject "813977 is your code to sign in to Compass"
Bruno: signed in: … | Invited to Launch | By ana · as an editor | Join | Decline | SPACES | Personal
```

Typing the sixth digit submits the code. Bruno's invitation is a card in his sidebar, Join or
Decline. In one app, an invitation sends no mail of its own: it waits for the address to sign in.
Chapter 18's directory mails org invitations.

## What this unlocks

- **Real people.** Accounts made by the people themselves, with no sign-in code of yours.
- **Spaces people are invited to,** by address, and see only once they accept.
- **An app that's safe to put online.** The ways in meant for this machine turn themselves off
  elsewhere.

## Your challenge

A person signed in by code has no name until they give one: Ana shows as "ana", Bruno as his
address. Ask your agent how a person sets their name, using Pairz's reference, and review where it
puts the form: on the person's own settings, through Pairz's Action, or in a route of its own?

Next, many orgs, and who pays.
