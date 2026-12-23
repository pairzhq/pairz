/**
 * The person's Settings (`/settings`, a tab or a part under it:
 * `/settings/integrations`): General first (how they show, their name, which
 * they change here, and their email; the language the app comes in, when it
 * comes in several, the `languages` resource; light or dark), with the parts
 * front ends put under it below (Notifications); then a tab for each
 * `userMenu` entry marked `tab`, in its order (Your AI); then Toolbox, only
 * its parts, as a second row of tabs (Integrations, Computers). Each entry's
 * part draws the page its `href` names, as a panel. An address naming nothing
 * there opens General. The pages' own addresses go on working. A tab or part
 * of its own opens its items in its place (`?item=`, see hosts/web/items.tsx), with
 * Back to its list above it.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Button,
  Card,
  chooseScheme,
  chosenScheme,
  Heading,
  Page,
  Radio,
  type Scheme,
  Stack,
  Tabs,
} from "../../../../hosts/web/mod.ts";
import {
  GENERAL,
  type Language,
  languagesOf,
  SETTINGS,
  settingsAt,
  settingsTabsOf,
  tabView,
  type UserMenuEntry,
} from "../menu.ts";
import { ItemBack, ItemsOf, pageItems } from "../../../../hosts/web/items.tsx";
import { NameDialog, Who } from "./me.tsx";
import { say } from "./words.ts";

const at = (key: string) => key === GENERAL ? SETTINGS : `${SETTINGS}/${encodeURIComponent(key)}`;

export const settingsView = (
  given: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const tabs = settingsTabsOf(ctx.resources.userMenu, {
    general: say("general"),
    toolbox: say("toolbox"),
  });
  const { tab, part } = settingsAt(tabs, given._id);
  const panel = "pairz-settings-panel";
  const show = (entry: UserMenuEntry) =>
    ctx.show(tabView(entry), {}, { ...ctx.hints, mode: "panel" });
  const item = (ctx.hints.query as Record<string, string> | undefined)?.item || undefined;
  // A tab or part alone on the page: its items open in its place, the address saying which.
  const showAlone = (entry: UserMenuEntry) => {
    const items = pageItems(at(entry.key!), item);
    return (
      <ItemsOf value={items}>
        {item ? <ItemBack to={entry.label} onBack={items.back} /> : null}
        {ctx.show(tabView(entry), {}, { ...ctx.hints, mode: "panel", ...(item ? { item } : {}) })}
      </ItemsOf>
    );
  };
  return (
    <Page title={say("settings")} icon="settings">
      <Tabs
        variant="line"
        label={say("settingsTabs")}
        value={tab.key}
        panel={panel}
        onChange={() => {}}
        tabs={tabs.map((t) => ({
          value: t.key,
          label: t.label,
          ...(t.icon ? { icon: t.icon } : {}),
          href: at(t.key),
        }))}
      />
      <div id={panel} role="tabpanel" className="pairz-settings-panel">
        {tab.key === GENERAL
          ? (
            <Stack gap="lg" className="pairz-settings-general">
              <General
                name={ctx.viewer?.label}
                email={ctx.viewer?.email}
                languages={languagesOf(ctx.resources.languages)}
                call={ctx.call}
              />
              {tab.parts.map((p) => (
                <section key={p.key} className="pairz-settings-part" aria-label={p.label}>
                  <Heading level={2} size={4}>{p.label}</Heading>
                  {show(p)}
                </section>
              ))}
            </Stack>
          )
          : tab.parts.length
          ? (
            <div className="pairz-settings-parts">
              <Tabs
                label={say("partsOf", { tab: tab.label })}
                value={part?.key ?? tab.key}
                panel={`${panel}-part`}
                onChange={() => {}}
                tabs={[...(tab.entry ? [tab.entry] : []), ...tab.parts].map((p) => ({
                  value: p.key!,
                  label: p.label,
                  ...(p.icon ? { icon: p.icon } : {}),
                  href: at(p.key!),
                }))}
              />
              <div id={`${panel}-part`} role="tabpanel">
                {part ? showAlone(part) : tab.entry ? showAlone(tab.entry) : null}
              </div>
            </div>
          )
          : tab.entry
          ? showAlone(tab.entry)
          : null}
      </div>
    </Page>
  );
};

/** How they show (their name to change: the menu's dialog), their language, light or dark. */
function General(
  { name, email, languages, call }: {
    name?: string;
    email?: string | null;
    languages: (Language & { code: string })[];
    call: ViewContext<ReactNode>["call"];
  },
): ReactNode {
  const [naming, setNaming] = useState(false);
  const [opened, setOpened] = useState(0);
  const [scheme, setScheme] = useState<Scheme>(chosenScheme);
  const schemes: [Scheme, string][] = [
    ["system", say("schemeSystem")],
    ["light", say("schemeLight")],
    ["dark", say("schemeDark")],
  ];
  return (
    <>
      <Card title={say("you")} className="pairz-settings-profile">
        <Stack gap="md" align="start">
          <p className="pairz-settings-about">{say("profileAbout")}</p>
          <div className="pairz-me-preview">
            <Who name={name} email={email} />
          </div>
          <Button
            icon="pencil"
            onClick={() => {
              setOpened((n) => n + 1);
              setNaming(true);
            }}
          >
            {name ? say("changeName") : say("addYourName")}
          </Button>
        </Stack>
        <NameDialog
          key={opened}
          open={naming}
          {...(name ? { name } : {})}
          email={email}
          call={call as never}
          onClose={() => setNaming(false)}
        />
      </Card>
      {languages.length
        ? (
          <Card title={say("language")} className="pairz-settings-language">
            <fieldset className="pairz-settings-choice">
              <legend className="pairz-sr">{say("language")}</legend>
              <Stack gap="sm">
                {languages.map((language) => (
                  <Radio
                    key={language.code}
                    name="pairz-language"
                    label={language.label}
                    checked={!!language.current}
                    // Another language is another page: the app serves its words there.
                    onChange={() => location.assign(language.href)}
                  />
                ))}
              </Stack>
            </fieldset>
          </Card>
        )
        : null}
      <Card title={say("scheme")} className="pairz-settings-scheme">
        <fieldset className="pairz-settings-choice">
          <legend className="pairz-sr">{say("scheme")}</legend>
          <Stack gap="sm">
            {schemes.map(([value, label]) => (
              <Radio
                key={value}
                name="pairz-scheme"
                label={label}
                checked={scheme === value}
                onChange={() => {
                  setScheme(value);
                  chooseScheme(value);
                }}
              />
            ))}
          </Stack>
        </fieldset>
      </Card>
    </>
  );
}
