/**
 * Pairz on Cloudflare Workers: each unit (here, a notebook at `/u/<id>`)
 * has its owner in a Durable Object of its own, with its store on the
 * object's SQLite; the Worker sends each request to its unit's object.
 *
 *   npm install && npm run dev        # wrangler dev: http://localhost:8787/u/mine/
 *   npm run smoke                     # what CI runs: sign in, a call, the socket, a restart
 */
import { atPath, defineFeature } from "pairz";
import { devSignIn } from "pairz/features/dev-sign-in";
import { identity } from "pairz/features/identity";
import { durableStore } from "pairz/stores/durable";
import { webPage } from "pairz/web/server";
import { unitObject, unitWorker } from "pairz/workers";
import page from "./dist/page.json" with { type: "json" };

type Env = { UNITS: unknown };

/** A notebook's notes, for the people signed in to it. */
const notes = defineFeature({
  name: "notes",
  collections: {
    note: { schema: { type: "object", properties: { text: { type: "string" } } } },
  },
  actions: {
    "note.add": {
      allow: (actor) => actor.kind === "person",
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: async (ctx, input: { text: string }) => {
        await ctx.db.collection("note").insertOne({ text: input.text });
        return { ok: true };
      },
    },
    "note.list": {
      allow: (actor) => actor.kind === "person",
      run: async (ctx) => (await ctx.db.collection("note").find({})).map((n) => n.text),
    },
  },
});

/** Each unit's owner: its store on the object's SQLite, its cookies its own on the shared host. */
export const Units = unitObject<Env>(async ({ id, storage }) => ({
  store: await durableStore(storage),
  features: [
    identity,
    devSignIn,
    notes,
    webPage,
    defineFeature({
      name: "notebook",
      resources: {
        page: { title: `Notebook ${id}`, code: page },
        // Every unit is on the same host: each names its cookies apart.
        cookies: { suffix: `_${id}` },
      },
    }),
  ],
}));

/** The Worker: `/u/<id>/…` to that unit's object. */
export default unitWorker<Env>({ binding: "UNITS", unitOf: atPath("/u") });
