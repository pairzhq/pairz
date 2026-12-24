/**
 * The welcome's step about what the org started with (chat's `welcome`):
 * each plugin with what it does, who came with it and what to do first; then
 * the others the person could add where they are, each opening its own
 * screen, which counts as having been welcomed.
 */
import type { ReactNode } from "react";
import { Avatar, Button, Card, go, Notice } from "pairz/web";
import { sayText } from "pairz/web/words";
import type { Started } from "../../contract.ts";
import type { Call } from "./load.ts";
import { Mark } from "./plugins.tsx";
import { screenOf } from "./start.tsx";
import { say } from "./words.ts";

export function StartedWith(
  { started: { plugins, others }, call, space }: {
    started: Started;
    call: Call;
    space?: string;
  },
): ReactNode {
  const add = async (plugin: string) => {
    await call("chat.welcomed", {}).catch(() => {});
    go(screenOf(space!, plugin));
  };
  return (
    <div className="plugins">
      {plugins.length ? null : <p className="plugins-intro">{say("startedNone")}</p>}
      {plugins.map((one) => (
        <section key={one.plugin} className="plugins-one" aria-label={one.title}>
          <header className="plugins-head">
            <Mark icon={one.icon} size={22} />
            <div className="plugins-text">
              <h2>{one.title}</h2>
              {one.description ? <p className="plugins-about">{sayText(one.description)}</p> : null}
              {one.from
                ? <span className="plugins-meta">{say("by", { maker: one.from })}</span>
                : null}
            </div>
          </header>
          {one.agents.length
            ? (
              <Card as="div" padding="none">
                <ul className="plugins-list" aria-label={say("whoCame")}>
                  {one.agents.map((agent) => (
                    <li key={agent.id} className="plugins-row">
                      <Avatar name={agent.name} kind="agent" icon={agent.icon} size={36} />
                      <div className="plugins-text">
                        <span className="plugins-name">{agent.name}</span>
                        {agent.description
                          ? <p className="plugins-about">{sayText(agent.description)}</p>
                          : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )
            : null}
          {one.state === "installing"
            ? <Notice tone="info" role="status">{say("arriving")}</Notice>
            : one.start
            ? <Notice tone="success" title={say("first")}>{sayText(one.start)}</Notice>
            : null}
        </section>
      ))}
      {others.length && space
        ? (
          <section className="plugins-section">
            <h3>{say("others")}</h3>
            <Card as="div" padding="none">
              <ul className="plugins-list" aria-label={say("others")}>
                {others.map((one) => (
                  <li key={one.plugin} className="plugins-row">
                    <Mark icon={one.icon} size={18} />
                    <div className="plugins-text">
                      <span className="plugins-name">{one.title}</span>
                      {one.description
                        ? <p className="plugins-about">{sayText(one.description)}</p>
                        : null}
                    </div>
                    <Button
                      size="sm"
                      aria-label={say("open", { name: one.title })}
                      onClick={() => void add(one.plugin)}
                    >
                      {say("look")}
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )
        : null}
    </div>
  );
}
