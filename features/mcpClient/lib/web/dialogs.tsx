/**
 * Installing an integration, connecting one by its address, and setting one
 * up with a client of its own: the dialogs the Integrations screens open.
 *
 * - In a space, or for the whole org, installing chooses how it's used (each
 *   person signs in, one account for the space, or no sign-in): one with no
 *   sign-in is turned on at once, and the space's one account is connected by
 *   who installs it, at the app's own sign-in page.
 * - In one's Personal space, connecting one by its address makes it their
 *   own: a sign-in on the app's page, or an API key.
 * - One that takes a key (its entry's `header`) asks for the person's, or lets
 *   them sign in on the app's page instead.
 * - Setting one up gives its client id and secret (the secret is sealed by
 *   the server and never shown again), with the redirect URI to register.
 */
import { type FormEvent, type ReactNode, useState } from "react";
import {
  Button,
  Checkbox,
  CopyButton,
  Dialog,
  Field,
  Icon,
  Input,
  Notice,
  Radio,
} from "../../../../hosts/web/mod.ts";
import type { McpInstallMode, McpIntegration } from "../../contract.ts";
import { type Call, follow, problemOf, type Started } from "./here.ts";
import { ORG } from "../../../spaces/contract.ts";
import type { Place } from "./integrations.tsx";
import { say } from "./words.ts";

/** An address a person typed, if it's one the server may reach: https, or this machine. */
function addressOf(raw: string): URL | string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return say("notAddress");
  }
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) return say("useHttps");
  return url;
}

/** A name for agents to call it by: what was typed, else the address's own. */
const nameOf = (typed: string, url: URL) =>
  (typed || url.hostname.replace(/^(mcp|api|www)\./, "").split(".")[0]!)
    .toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^[^a-z]+/, "").slice(0, 24) || "app";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** The modes a place offers: only a space has one account for everyone. */
const modesOf = (place: Place): McpInstallMode[] =>
  place.in === ORG ? ["each", "none"] : ["each", "space", "none"];

/** Installs one (in a space, or for everyone), or connects one by its address (one's own). */
export function InstallDialog(
  { open, call, place, callback, onClose, onDone }: {
    open: boolean;
    call: Call;
    place: Place;
    callback?: string;
    onClose(): void;
    /** Done: with what to say, if anything. */
    onDone(said?: string): void;
  },
): ReactNode {
  const mine = !!place.personal;
  const org = place.in === ORG;
  const [mode, setMode] = useState<McpInstallMode>("each");
  const [useKey, setUseKey] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const url = addressOf(text(form, "url"));
    if (typeof url === "string") return setProblem(url);
    const name = nameOf(text(form, "name"), url);
    const token = text(form, "token");
    const clientId = text(form, "clientId");
    const clientSecret = text(form, "clientSecret");
    // Never kept here: sent once, and sealed by the server.
    const client = !useKey && clientId
      ? { clientId, ...(clientSecret ? { clientSecret } : {}) }
      : {};
    setBusy(true);
    setProblem(undefined);
    let installed: string | undefined;
    try {
      if (mine) {
        const started = await call<Started>("mcp.connect", {
          url: url.href,
          name,
          ...(useKey && token ? { token } : {}),
          ...client,
        });
        if (started.status === "pending") return onDone(say("pendingNote"));
        if (!follow(started)) onDone();
        return;
      }
      const added = await call<{ server: string; status: string }>("mcp.add", {
        url: url.href,
        name,
        space: place.in,
        tools: ["*"],
        mode,
        ...client,
      });
      if (added.status === "pending") return onDone(say("pendingNote"));
      installed = added.server;
      // Each person signs in: installed, for each to connect. No sign-in: checked, and on
      // already. One account for the space: its manager connects it now.
      if (mode === "each") return onDone(say("installedNote", { name }));
      if (mode === "none") return onDone(say("turnedOnNote", { name }));
      const started = await call<Started>("mcp.connect", { server: added.server });
      if (!follow(started)) onDone(say("turnedOnNote", { name }));
    } catch (error) {
      const said = problemOf(error, say("installFailed"));
      const code = (error as { code?: string }).code;
      // Installed as needing no sign-in, but it asks for one: not installed; each signs in instead.
      if (code === "mcp_signs_in") {
        if (installed) await call("mcp.remove", { server: installed }).catch(() => undefined);
        setMode("each");
        return setProblem(said);
      }
      if (code === "mcp_setup") {
        // Installed, but it needs a client of its own: the list says so, and offers Set up.
        return onDone(say("setupNoClients"));
      }
      setProblem(said);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title={mine
        ? say("connectTitle")
        : org
        ? say("installForEveryoneTitle")
        : say("installTitle")}
      description={mine ? say("connectNote") : say("installNote")}
    >
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      <form className="mcp-form" onSubmit={(event) => void submit(event)}>
        <Field label={say("serverAddress")} hint={say("serverAddressHint")}>
          {(control) => (
            <Input
              {...control}
              name="url"
              type="url"
              required
              placeholder="https://"
              autoFocus
              inputMode="url"
              autoComplete="off"
            />
          )}
        </Field>
        <Field label={say("name")} hint={say("nameHint")}>
          {(control) => (
            <Input
              {...control}
              name="name"
              maxLength={24}
              placeholder="linear"
              autoComplete="off"
            />
          )}
        </Field>
        {mine
          ? (
            <Checkbox
              checked={useKey}
              onChange={(event) => setUseKey(event.currentTarget.checked)}
              label={say("apiKey")}
            />
          )
          : (
            <fieldset className="mcp-modes">
              <legend className="mcp-section-title">{say("howUsed")}</legend>
              {modesOf(place).map((each) => (
                <div key={each} className="mcp-mode">
                  <Radio
                    name="mode"
                    value={each}
                    checked={mode === each}
                    onChange={() => setMode(each)}
                    label={each === "space"
                      ? say("modeSpace")
                      : each === "none"
                      ? say("modeNone")
                      : say("modeEach")}
                  />
                  <p className="mcp-mode-lets">
                    {each === "space"
                      ? say("modeSpaceLets")
                      : each === "none"
                      ? say("modeNoneLets")
                      : say("modeEachLets")}
                  </p>
                </div>
              ))}
            </fieldset>
          )}
        {useKey
          ? (
            <Field label={say("apiKeyField")} hint={say("sealedHint")}>
              {(control) => (
                <Input {...control} name="token" type="password" required autoComplete="off" />
              )}
            </Field>
          )
          : mode !== "none"
          ? (
            <details
              className="mcp-advanced"
              open={advanced}
              onToggle={(event) => setAdvanced(event.currentTarget.open)}
            >
              <summary>
                <Icon name="chevron" size={14} className="mcp-advanced-chevron" />
                {say("advanced")}
              </summary>
              <div className="mcp-advanced-body">
                <ClientFields callback={callback} />
              </div>
            </details>
          )
          : null}
        <div className="mcp-form-foot">
          <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {mine
              ? useKey ? say("connect") : say("continueSignIn")
              : org
              ? say("installForEveryone")
              : say("install")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Connects one that takes a key with the person's own, sent once and sealed by the server. */
export function KeyDialog(
  { row, call, onSignIn, onClose, onDone }: {
    row: McpIntegration;
    call: Call;
    onSignIn(): void;
    onClose(): void;
    onDone(): void;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = text(new FormData(event.currentTarget), "token");
    setBusy(true);
    setProblem(undefined);
    try {
      await call("mcp.connect", { server: row.server, token });
      onDone();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      title={say("keyTitle", { name: row.name })}
      description={say("keyNote")}
    >
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      <form className="mcp-form" onSubmit={(event) => void submit(event)}>
        <Field label={say("apiKeyField")} hint={say("sealedHint")}>
          {(control) => (
            <Input {...control} name="token" type="password" required autoComplete="off" />
          )}
        </Field>
        <div className="mcp-form-foot">
          <Button variant="ghost" onClick={onSignIn}>{say("signInInstead")}</Button>
          <Button type="submit" variant="primary" loading={busy}>{say("connect")}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** A client of its own: the redirect URI to register, its id, and its secret (never shown again). */
function ClientFields(
  { callback, clientId, hasSecret }: { callback?: string; clientId?: string; hasSecret?: boolean },
): ReactNode {
  return (
    <>
      <p>{say("advancedNote")}</p>
      {callback
        ? (
          <p className="mcp-callback">
            <code>{callback}</code>
            <CopyButton text={callback} label={say("copy")} />
          </p>
        )
        : null}
      <Field label={say("clientId")} hint={say("clientIdHint")}>
        {(control) => (
          <Input
            {...control}
            name="clientId"
            maxLength={500}
            defaultValue={clientId ?? ""}
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </Field>
      <Field
        label={say("clientSecret")}
        hint={hasSecret ? say("clientSecretSaved") : say("sealedHint")}
      >
        {(control) => (
          <Input
            {...control}
            name="clientSecret"
            type="password"
            maxLength={2000}
            placeholder={hasSecret ? say("saved") : ""}
            autoComplete="new-password"
          />
        )}
      </Field>
    </>
  );
}

/** Sets one up: its address and the client it signs in with. Changing either signs everyone out. */
export function SetupDialog(
  { open, row, call, callback, onClose, onDone }: {
    open: boolean;
    row: McpIntegration;
    call: Call;
    callback?: string;
    onClose(): void;
    onDone(): void;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const url = addressOf(text(form, "url"));
    if (typeof url === "string") return setProblem(url);
    const clientSecret = text(form, "clientSecret");
    setBusy(true);
    setProblem(undefined);
    try {
      await call("mcp.edit", {
        server: row.server,
        url: url.href,
        clientId: text(form, "clientId"),
        // Never kept here: sent once, and sealed by the server. Empty keeps the saved one.
        ...(clientSecret ? { clientSecret } : {}),
      });
      onDone();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      title={say("setupTitle", { name: row.name })}
      description={say("setupNote", { name: row.name })}
    >
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      <form className="mcp-form" onSubmit={(event) => void submit(event)}>
        <Field label={say("serverAddress")} hint={say("serverAddressHint")}>
          {(control) => (
            <Input
              {...control}
              name="url"
              type="url"
              required
              defaultValue={row.url}
              inputMode="url"
              autoComplete="off"
            />
          )}
        </Field>
        <ClientFields callback={callback} clientId={row.clientId} hasSecret={row.hasSecret} />
        <div className="mcp-form-foot">
          <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
          <Button type="submit" variant="primary" loading={busy}>{say("save")}</Button>
        </div>
      </form>
    </Dialog>
  );
}
