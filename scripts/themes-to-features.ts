#!/usr/bin/env node
/**
 * Moves an app made on 1.0.0-rc.96 or rc.97 to each feature's own entry point, once.
 * Pairz's themes are gone: `pairz/features/agents`, `access`, `interfaces`,
 * `compute` and `billing`, and every entry point under them. Each feature is
 * imported from its own, `pairz/features/<name>`, with `/web`, `/terminal`
 * and `/contract` where it has them, and a few names changed. The old entry
 * points are gone, with no aliases, so an app moves once, with this script.
 * Node 24 or newer, no dependencies:
 *
 *   node themes-to-features.ts <app> --dry-run   # what it would change, writing nothing
 *   node themes-to-features.ts <app>             # changes it, and says what it changed
 *
 * What it does, in the folder given and every folder under it, in code
 * (`.ts`, `.tsx`, `.js`, `.jsx` and their `m`/`c` kinds):
 *
 * - **Imports and re-exports** of an old entry point (`pairz/…`, `copilotz/…`,
 *   `@pairz/pairz/…`, `jsr:` and `npm:` ones, a version kept as written: a
 *   pinned one needs 1.0.0-rc.98) become one per new entry point its names
 *   went to:
 *   `import { spaces, devSignIn } from "pairz/features/access"` is
 *   `import { spaces } from "pairz/features/spaces"` and
 *   `import { devSignIn } from "pairz/features/dev-sign-in"`.
 * - **Renamed:** `usageFeature` is `usage`, `terminalFeature` `terminal`,
 *   `accessTerminal` `spacesTerminal`, `chatChannelsPtBR` `chatChannelsPtBr`,
 *   and the theme contracts' `AccountProfile` and `WhatsAppSection` are
 *   accounts' and WhatsApp's `Profile` and `Section`. The code says the new
 *   name, unless the file uses it already (`terminal`, the terminal host's),
 *   or has the old one where a rename could change what it means (a key,
 *   `export { usageFeature }`, a parameter of its own): then the import keeps
 *   the old one, `terminal as terminalFeature`, and only the import changes.
 * - **`access`** was `[spaces, identity, contacts]`, each imported from its
 *   own entry point now: `...access` in an array is `spaces, identity,
 *   contacts` when every use of `access` is one; else `access` is that array,
 *   declared after its import, and its uses are left for a person. One the
 *   file declares itself (a local `spaces`) comes as `spacesFeature`.
 * - **`directory.member(dir, org)`** is `directoryMember(dir, org)`, imported
 *   from `@pairz/directory`.
 * - **`@pairz/directory/contract`** is the directory's contract for the
 *   server too: the browser half it was (`useOrgs`, `enterOrg`, `type Orgs`…)
 *   is imported from `@pairz/directory/web`.
 *
 * It skips `node_modules`, `.pairz`, `.git`, `dist` and `coverage`, never
 * touches a CHANGELOG, and reads no `.env`. Last, it lists what's for a
 * person: an `import * as` or `export *` of a theme, a dynamic `import()` of
 * one, a name no entry point has, a name the file already uses, and every
 * old entry point or name left in prose (comments, Markdown, an import map).
 * Then run `pairz gen` and `npm run check`.
 *
 * A limit: its tokenizer may misread a regex literal with a backtick in it, or
 * a backtick in JSX text, as a template; the type check catches what it misses.
 *
 * An app on 1.0.0-rc.95 or older runs `plugins-to-features.ts` (rc.96's)
 * first. The lexer is that script's: each is a file of its own, to download.
 */
import { lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

/**
 * What each new entry point exports that an old one did, by its path after `pairz/`: where
 * a name goes (each old entry's first of `to` that has it).
 */
const NAMES: Record<string, string> = {
  "features/accounts":
    "accounts default Status Account OAuth TokenAnswer Profile AccountProvider ProviderShown AccountSection Connecting Changed base64url challenge codeWord digest expiresOf random SKEW tokens seal Tokens unseal AccountsSettings accountHeaders",
  "features/accounts/contract":
    "Status Account OAuth TokenAnswer Profile AccountProvider ProviderShown AccountSection Connecting Changed base64url challenge codeWord digest expiresOf random SKEW tokens seal Tokens unseal AccountsSettings accountHeaders",
  "features/accounts/web":
    "accountsWeb default Status Account OAuth TokenAnswer Profile AccountProvider ProviderShown AccountSection Connecting Changed base64url challenge codeWord digest expiresOf random SKEW tokens seal Tokens unseal AccountsSettings accountHeaders",
  "features/api": "api default ApiKey KeyActor roleOf ApiPreset",
  "features/api/contract": "ApiKey KeyActor roleOf ApiPreset",
  "features/api/web": "apiWeb default ApiKey KeyActor roleOf ApiPreset",
  "features/chat":
    "chat default File FileAbout FILE_CHARS FILE_DATA textual Live LiveCall Message heldTold isAnswer AdditionShown Moving MovingPlace Thread notesOf handDraft Wait ActionTool Addition AdditionEntry Agent AskView ChatSettings ComposerControl ComposerNote ContextEntry ConversationView HomeView Offer Prompt RefusalView Sending ShownCall Step Tool ToolAnnotations ToolContext ToolSource ToolViews Turn WelcomeStep tool FAILED runTool sourcedTools toldOf ToolAt ToolRun toolsOf toolText Origin originKey originOf Ask ask Asking letOrigin Letting SAID said withdraw Answer ANSWERS Approval Grant SHARE BACK workIn WorkVerb AgentModel AgentSource Roster RosterSource Team CONTACT_TEXT ContactSend MEDIA_TYPE MEDIA_TYPE_LENGTH agentsNamed agentsOf agentsShown defaults modelOf SEND lineage",
  "features/chat-channels": "chatChannels default",
  "features/chat-channels-pt-br": "default",
  "features/chat/contract":
    "File FileAbout FILE_CHARS FILE_DATA textual Live LiveCall Message heldTold isAnswer AdditionShown Moving MovingPlace Thread notesOf handDraft Wait ActionTool Addition AdditionEntry Agent AskView ChatSettings ComposerControl ComposerNote ContextEntry ConversationView HomeView Offer Prompt RefusalView Sending ShownCall Step Tool ToolAnnotations ToolContext ToolSource ToolViews Turn WelcomeStep tool FAILED runTool sourcedTools toldOf ToolAt ToolRun toolsOf toolText Origin originKey originOf Ask ask Asking letOrigin Letting SAID said withdraw Answer ANSWERS Approval Grant SHARE BACK workIn WorkVerb AgentModel AgentSource Roster RosterSource Team CONTACT_TEXT ContactSend MEDIA_TYPE MEDIA_TYPE_LENGTH agentsNamed agentsOf agentsShown defaults modelOf SEND lineage",
  "features/chat/terminal":
    "chatTerminal default File FileAbout FILE_CHARS FILE_DATA textual Live LiveCall Message heldTold isAnswer AdditionShown Moving MovingPlace Thread notesOf handDraft Wait ActionTool Addition AdditionEntry Agent AskView ChatSettings ComposerControl ComposerNote ContextEntry ConversationView HomeView Offer Prompt RefusalView Sending ShownCall Step Tool ToolAnnotations ToolContext ToolSource ToolViews Turn WelcomeStep tool FAILED runTool sourcedTools toldOf ToolAt ToolRun toolsOf toolText Origin originKey originOf Ask ask Asking letOrigin Letting SAID said withdraw Answer ANSWERS Approval Grant SHARE BACK workIn WorkVerb AgentModel AgentSource Roster RosterSource Team CONTACT_TEXT ContactSend MEDIA_TYPE MEDIA_TYPE_LENGTH agentsNamed agentsOf agentsShown defaults modelOf SEND lineage",
  "features/chat/web":
    "chatWeb default File FileAbout FILE_CHARS FILE_DATA textual Live LiveCall Message heldTold isAnswer AdditionShown Moving MovingPlace Thread notesOf handDraft Wait ActionTool Addition AdditionEntry Agent AskView ChatSettings ComposerControl ComposerNote ContextEntry ConversationView HomeView Offer Prompt RefusalView Sending ShownCall Step Tool ToolAnnotations ToolContext ToolSource ToolViews Turn WelcomeStep tool FAILED runTool sourcedTools toldOf ToolAt ToolRun toolsOf toolText Origin originKey originOf Ask ask Asking letOrigin Letting SAID said withdraw Answer ANSWERS Approval Grant SHARE BACK workIn WorkVerb AgentModel AgentSource Roster RosterSource Team CONTACT_TEXT ContactSend MEDIA_TYPE MEDIA_TYPE_LENGTH agentsNamed agentsOf agentsShown defaults modelOf SEND lineage",
  "features/computers":
    "computers default ArchiveInput Failed HttpRequestHead HttpResponseHead Job JobsStartInput Scope TerminalResult WORK POOL POOL_KIND PoolAssign PoolRelease Computer Desk EnvVar Preview Domain ComputersSettings PreviewsSettings PublishSettings CustomHostnames DnsTxt ComputerWake WakeEstimate ComputerCost ComputerPrices Downloads releaseOf RELEASES Pool PoolOptions offerUpdate upgradeAsks Upgraded EnvChanged computerDownloads startPool",
  "features/computers/contract":
    "ArchiveInput Failed HttpRequestHead HttpResponseHead Job JobsStartInput Scope TerminalResult WORK POOL POOL_KIND PoolAssign PoolRelease Computer Desk EnvVar Preview Domain ComputersSettings PreviewsSettings PublishSettings CustomHostnames DnsTxt ComputerWake WakeEstimate ComputerCost ComputerPrices Downloads releaseOf RELEASES Pool PoolOptions offerUpdate upgradeAsks Upgraded EnvChanged computerDownloads startPool",
  "features/computers/terminal":
    "computersTerminal default ArchiveInput Failed HttpRequestHead HttpResponseHead Job JobsStartInput Scope TerminalResult WORK POOL POOL_KIND PoolAssign PoolRelease Computer Desk EnvVar Preview Domain ComputersSettings PreviewsSettings PublishSettings CustomHostnames DnsTxt ComputerWake WakeEstimate ComputerCost ComputerPrices Downloads releaseOf RELEASES Pool PoolOptions offerUpdate upgradeAsks Upgraded EnvChanged computerDownloads startPool",
  "features/computers/web":
    "computersWeb default ArchiveInput Failed HttpRequestHead HttpResponseHead Job JobsStartInput Scope TerminalResult WORK POOL POOL_KIND PoolAssign PoolRelease Computer Desk EnvVar Preview Domain ComputersSettings PreviewsSettings PublishSettings CustomHostnames DnsTxt ComputerWake WakeEstimate ComputerCost ComputerPrices Downloads releaseOf RELEASES Pool PoolOptions offerUpdate upgradeAsks Upgraded EnvChanged computerDownloads startPool",
  "features/contacts": "contacts default Contact CONTACT contactOf",
  "features/contacts/contract": "Contact CONTACT contactOf",
  "features/contacts/web": "contactsWeb default Contact CONTACT contactOf",
  "features/dev-sign-in": "devSignIn default",
  "features/email":
    "email default EmailAttachment EmailMessage EmailAdapter SmtpSettings SendmailSettings EmailSettings CapturedMail captureEmail mime quotedPrintable typeOf allowed",
  "features/email-sign-in":
    "emailSignIn default INVITE_FRAGMENT EmailWords EmailSignInMessages EmailSignInHost EmailSignInSettings SignedInByEmail",
  "features/email-sign-in/contract":
    "INVITE_FRAGMENT EmailWords EmailSignInMessages EmailSignInHost EmailSignInSettings SignedInByEmail",
  "features/email/contract":
    "EmailAttachment EmailMessage EmailAdapter SmtpSettings SendmailSettings EmailSettings CapturedMail captureEmail mime quotedPrintable typeOf allowed",
  "features/google-sign-in": "googleSignIn default GoogleKeys Claims Jwk verify GoogleSettings",
  "features/history": "history default HistorySettings Outline Summary",
  "features/identity": "identity default Credential Person hash SESSION signedIn",
  "features/identity/contract": "Credential Person hash SESSION signedIn",
  "features/maintenance":
    "maintenance default serveMaintenance MaintenanceSettings MaintenanceLog MaintenanceActor isMaintenance",
  "features/maintenance/contract":
    "serveMaintenance MaintenanceSettings MaintenanceLog MaintenanceActor isMaintenance",
  "features/mcp": "mcp default DeclaredServer MCP_LIMITS McpLimits McpSettings McpTool",
  "features/mcp/contract": "DeclaredServer MCP_LIMITS McpLimits McpSettings McpTool",
  "features/mcpClient":
    "mcpClient default PreregisteredClient McpClientSettings McpTool McpStatus McpConnected",
  "features/memory": "memory default Memory MemorySettings",
  "features/memory-extraction": "memoryExtraction default",
  "features/memory/terminal": "memoryTerminal default Memory MemorySettings",
  "features/memory/web": "memoryWeb default Memory MemorySettings",
  "features/openapi":
    "FILE_TYPES openapi OpenApiHeaders OpenApiSettings OpenApiOptions OpenApiOperation OpenApi OpenApiFile",
  "features/openapi/contract":
    "OpenApiHeaders OpenApiSettings OpenApiOptions OpenApiOperation OpenApi OpenApiFile",
  "features/password-sign-in":
    "passwordSignIn default PasswordSignInSettings hashPassword verifyPassword SAID",
  "features/password-sign-in/contract": "PasswordSignInSettings hashPassword verifyPassword SAID",
  "features/push": "push default vapidKeys PushSettings PushDevice PushNotice",
  "features/push/web": "pushWeb default vapidKeys PushSettings PushDevice PushNotice",
  "features/routines": "routines default ListedRoutine Routine RoutineRun Schedule RoutinePanel",
  "features/routines/contract": "ListedRoutine Routine RoutineRun Schedule RoutinePanel",
  "features/routines/web":
    "routinesWeb default ListedRoutine Routine RoutineRun Schedule RoutinePanel",
  "features/skills": "skills default SkillDoc SkillFile ShownSkill Skill planning",
  "features/skills/contract": "SkillDoc SkillFile ShownSkill Skill planning",
  "features/skills/web": "skillsWeb default SkillDoc SkillFile ShownSkill Skill planning",
  "features/spaces":
    "spaces default Reached Space Member Invitation Request Verb DeclaredSpace Profile idsIn nameOf namesFor namesIn namesOf NamesResource NamesSource picturesIn PROFILE withNames audience beyond may must mustOwnOr present sharedWith Beyond memberKey ORG ORG_ROLES OrgRole orgRoleOf PUBLIC Reach reachOf ROLES runsOrg seesOrgUsage Shared DirectoryPort PERSONAL SpaceTab SpaceSidebar SpaceAgents SpaceMembers SpaceInvite",
  "features/spaces/contract":
    "Reached Space Member Invitation Request Verb DeclaredSpace Profile idsIn nameOf namesFor namesIn namesOf NamesResource NamesSource picturesIn PROFILE withNames audience beyond may must mustOwnOr present sharedWith Beyond memberKey ORG ORG_ROLES OrgRole orgRoleOf PUBLIC Reach reachOf ROLES runsOrg seesOrgUsage Shared DirectoryPort PERSONAL SpaceTab SpaceSidebar SpaceAgents SpaceMembers SpaceInvite",
  "features/spaces/terminal":
    "default Reached Space Member Invitation Request Verb DeclaredSpace Profile idsIn nameOf namesFor namesIn namesOf NamesResource NamesSource picturesIn PROFILE withNames audience beyond may must mustOwnOr present sharedWith Beyond memberKey ORG ORG_ROLES OrgRole orgRoleOf PUBLIC Reach reachOf ROLES runsOrg seesOrgUsage Shared DirectoryPort PERSONAL SpaceTab SpaceSidebar SpaceAgents SpaceMembers SpaceInvite",
  "features/spaces/web":
    "spacesWeb default Reached Space Member Invitation Request Verb DeclaredSpace Profile idsIn nameOf namesFor namesIn namesOf NamesResource NamesSource picturesIn PROFILE withNames audience beyond may must mustOwnOr present sharedWith Beyond memberKey ORG ORG_ROLES OrgRole orgRoleOf PUBLIC Reach reachOf ROLES runsOrg seesOrgUsage Shared DirectoryPort PERSONAL SpaceTab SpaceSidebar SpaceAgents SpaceMembers SpaceInvite AGENT_ROLES",
  "features/terminal":
    "terminal default ShellState Printed Terminal Command Commands Notices command dim accent bold red short plain",
  "features/terminal-shell": "terminalShell default",
  "features/usage":
    "usage default Use UsageRecord Parts partsOf priced PriceRate Quantities Rate rate Rollups Totals totals UNITS CATEGORIES Categories ActivityCall ActivityItem ActivityKind UsageName UsageSettings",
  "features/usage/terminal":
    "usageTerminal default Use UsageRecord Parts partsOf priced PriceRate Quantities Rate rate Rollups Totals totals UNITS CATEGORIES Categories ActivityCall ActivityItem ActivityKind UsageName UsageSettings",
  "features/usage/web":
    "usageWeb default Use UsageRecord Parts partsOf priced PriceRate Quantities Rate rate Rollups Totals totals UNITS CATEGORIES Categories ActivityCall ActivityItem ActivityKind UsageName UsageSettings",
  "features/voice":
    "voice default VoiceCall VoiceBlock DeclaredVoiceNumber VOICE_GAP VOICE_KEEP VOICE_LIMITS VoiceLimits VOICE_TEXTS VoiceTexts VoiceNumber VoiceSettings twilioSignature",
  "features/voice/contract":
    "VoiceCall VoiceBlock DeclaredVoiceNumber VOICE_GAP VOICE_KEEP VOICE_LIMITS VoiceLimits VOICE_TEXTS VoiceTexts VoiceNumber VoiceSettings twilioSignature",
  "features/web-lines": "webLines default DeclaredSite WEB_LIMITS WebLimits WebSettings",
  "features/web-lines/contract": "DeclaredSite WEB_LIMITS WebLimits WebSettings",
  "features/web-shell":
    "webShell default Section Panel PaletteSource UserMenuEntry ShellSettings onOrgsChanged ORG_ROLES orgRoleName orgsChanged OrgSection OrgsShown OrgsSlot runs seesOrgUsage Standing restand useStanding",
  "features/web-shell/contract":
    "Section Panel PaletteSource UserMenuEntry ShellSettings onOrgsChanged ORG_ROLES orgRoleName orgsChanged OrgSection OrgsShown OrgsSlot runs seesOrgUsage Standing restand useStanding",
  "features/webTools":
    "webTools default SearchResult SearchRequest SearchAdapter Resolve WebToolsSettings WebToolsContext allowed blocked",
  "features/webTools/contract":
    "SearchResult SearchRequest SearchAdapter Resolve WebToolsSettings WebToolsContext allowed blocked",
  "features/whatsapp":
    "whatsapp default WhatsAppNumber WhatsAppPhone GAP WINDOW WhatsAppCode WhatsAppThread DeclaredNumber TemplateSend WhatsAppSettings WhatsAppTemplate WhatsAppTemplatesSettings buttons Card carousel Choice clip document image list Row Section text WaMedia WaPart hookRoute",
  "features/whatsapp/contract":
    "WhatsAppNumber WhatsAppPhone GAP WINDOW WhatsAppCode WhatsAppThread DeclaredNumber TemplateSend WhatsAppSettings WhatsAppTemplate WhatsAppTemplatesSettings buttons Card carousel Choice clip document image list Row Section text WaMedia WaPart hookRoute",
  "features/whatsapp/web":
    "whatsappWeb default WhatsAppNumber WhatsAppPhone GAP WINDOW WhatsAppCode WhatsAppThread DeclaredNumber TemplateSend WhatsAppSettings WhatsAppTemplate WhatsAppTemplatesSettings buttons Card carousel Choice clip document image list Row Section text WaMedia WaPart hookRoute",
  "google": "GoogleAuthOptions googleToken ComputeEngine VerifyOptions verifyIdentityToken",
  "terminal":
    "terminal TerminalOptions Entry Scrollback Part ShellState Printed Terminal Command Commands Notices command dim accent bold red short plain",
};

/**
 * Each old entry point, by its path after `pairz/`: the entries its names went to (a name goes to
 * the first that has it), and those `exact` says, a renamed one's new entry and name.
 */
const MOVED: Record<string, { to: string[]; exact?: Record<string, [string, string]> }> = {
  "features/agents": {
    to: [
      "features/chat",
      "features/webTools",
      "features/openapi",
      "features/mcpClient",
      "features/routines",
      "features/skills",
      "features/history",
      "features/memory",
      "features/memory-extraction",
    ],
  },
  "features/agents/contract": {
    to: [
      "features/chat/contract",
      "features/webTools/contract",
      "features/openapi/contract",
      "features/routines/contract",
      "features/skills/contract",
    ],
  },
  "features/agents/web": {
    to: [
      "features/chat-channels",
      "features/chat-channels-pt-br",
      "features/chat/web",
      "features/memory/web",
      "features/routines/web",
      "features/skills/web",
    ],
    exact: { chatChannelsPtBR: ["features/chat-channels-pt-br", "chatChannelsPtBr"] },
  },
  "features/agents/terminal": { to: ["features/chat/terminal", "features/memory/terminal"] },
  "features/agents/chat": { to: ["features/chat"] },
  "features/agents/history": { to: ["features/history"] },
  "features/agents/memory": { to: ["features/memory", "features/memory-extraction"] },
  "features/agents/skills": { to: ["features/skills"] },
  "features/agents/routines": { to: ["features/routines"] },
  "features/agents/openapi": { to: ["features/openapi"] },
  "features/agents/webtools": { to: ["features/webTools"] },
  "features/access": {
    to: [
      "features/spaces",
      "features/accounts",
      "features/email",
      "features/email-sign-in",
      "features/google-sign-in",
      "features/identity",
      "features/contacts",
      "features/password-sign-in",
      "features/dev-sign-in",
    ],
    // Its `Profile` was accounts' (spaces' wasn't exported there).
    exact: { Profile: ["features/accounts", "Profile"] },
  },
  "features/access/contract": {
    to: [
      "features/spaces/contract",
      "features/accounts/contract",
      "features/email/contract",
      "features/email-sign-in/contract",
      "features/identity/contract",
      "features/contacts/contract",
      "features/password-sign-in/contract",
    ],
    exact: {
      AccountProfile: ["features/accounts/contract", "Profile"],
      // Words for the browser: spaces' web side's contract.
      AGENT_ROLES: ["features/spaces/web", "AGENT_ROLES"],
    },
  },
  "features/access/web": {
    to: ["features/accounts/web", "features/contacts/web", "features/spaces/web"],
  },
  "features/access/terminal": {
    to: ["features/spaces/terminal"],
    exact: { accessTerminal: ["features/spaces/terminal", "spacesTerminal"] },
  },
  "features/access/spaces": { to: ["features/spaces"] },
  "features/access/identity": { to: ["features/identity"] },
  "features/access/contacts": { to: ["features/contacts"] },
  "features/access/google": { to: ["features/google-sign-in"] },
  "features/access/email": {
    to: ["features/email", "features/email-sign-in", "features/password-sign-in"],
  },
  "features/access/dev": { to: ["features/dev-sign-in"] },
  "features/access/accounts": { to: ["features/accounts"] },
  "features/billing": {
    to: ["features/usage"],
    exact: { usageFeature: ["features/usage", "usage"] },
  },
  "features/billing/web": { to: ["features/usage/web"] },
  "features/billing/terminal": { to: ["features/usage/terminal"] },
  "features/compute": { to: ["features/computers", "google"] },
  "features/compute/contract": { to: ["features/computers/contract"] },
  "features/compute/web": { to: ["features/computers/web"] },
  "features/compute/terminal": { to: ["features/computers/terminal"] },
  "features/compute/downloads": { to: ["features/computers"] },
  "features/compute/program": { to: ["features/computers"] },
  "features/interfaces": {
    to: [
      "features/whatsapp",
      "features/terminal",
      "features/voice",
      "features/maintenance",
      "features/mcp",
      "features/api",
      "features/push",
      "features/web-lines",
    ],
    exact: { terminalFeature: ["features/terminal", "terminal"] },
  },
  "features/interfaces/contract": {
    to: [
      "features/whatsapp/contract",
      "features/web-shell/contract",
      "features/voice/contract",
      "features/mcp/contract",
      "features/api/contract",
      "features/maintenance/contract",
      "features/web-lines/contract",
    ],
    exact: {
      Section: ["features/web-shell/contract", "Section"],
      WhatsAppSection: ["features/whatsapp/contract", "Section"],
    },
  },
  "features/interfaces/web": {
    to: ["features/web-shell", "features/api/web", "features/push/web", "features/whatsapp/web"],
  },
  "features/interfaces/terminal": { to: ["terminal", "features/terminal-shell"] },
  "features/interfaces/mcp": { to: ["features/mcp"] },
  "features/interfaces/api": { to: ["features/api"] },
  "features/interfaces/whatsapp": { to: ["features/whatsapp"] },
  "features/interfaces/voice": { to: ["features/voice"] },
};

type Part = { kind: "code" | "string" | "comment" | "regex"; text: string };

/** JavaScript or TypeScript (JSX too) as code, strings, comments and regular expressions. */
export function lex(source: string): Part[] {
  const parts: Part[] = [];
  const push = (kind: Part["kind"], text: string) => {
    if (!text) return;
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  /** The brace depth at each template literal's open `${`. */
  const templates: number[] = [];
  let depth = 0;
  let previous = ""; // the last code character that isn't space
  let i = 0;
  const template = () => {
    // From just after "`" or "}": up to the closing "`" or the next "${".
    let j = i;
    while (
      j < source.length && source[j] !== "`" && !(source[j] === "$" && source[j + 1] === "{")
    ) {
      j += source[j] === "\\" ? 2 : 1;
    }
    push("string", source.slice(i, j));
    if (source[j] === "`") {
      push("code", "`");
      i = j + 1;
    } else if (j < source.length) {
      push("code", "${");
      templates.push(depth);
      depth++;
      i = j + 2;
    } else i = j;
    previous = "`";
  };
  while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      push("comment", source.slice(i, end < 0 ? source.length : end));
      i = end < 0 ? source.length : end;
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end < 0 ? source.length : end + 2;
      push("comment", source.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== c && source[j] !== "\n") {
        j += source[j] === "\\" ? 2 : 1;
      }
      push("code", c);
      push("string", source.slice(i + 1, Math.min(j, source.length)));
      if (source[j] === c) push("code", c);
      i = source[j] === c ? j + 1 : j;
      previous = c;
    } else if (c === "`") {
      push("code", "`");
      i++;
      template();
    } else if (c === "}" && templates.at(-1) === depth - 1) {
      templates.pop();
      depth--;
      push("code", "}");
      i++;
      template();
    } else if (c === "/" && /^$|[(,=:[!&|?{;+\-*%~^]$/.test(previous)) {
      // A regular expression, when it closes on its line; else a division (or JSX's `</`).
      let j = i + 1, inClass = false;
      while (j < source.length && source[j] !== "\n") {
        if (source[j] === "\\") j++;
        else if (source[j] === "[") inClass = true;
        else if (source[j] === "]") inClass = false;
        else if (source[j] === "/" && !inClass) break;
        j++;
      }
      if (source[j] === "/") {
        while (/[a-z]/.test(source[j + 1] ?? "")) j++;
        push("regex", source.slice(i, j + 1));
        i = j + 1;
        previous = "/";
      } else {
        push("code", c);
        i++;
        previous = c;
      }
    } else {
      if (c === "{") depth++;
      else if (c === "}") depth--;
      push("code", c);
      if (!/\s/.test(c)) previous = c;
      i++;
    }
  }
  return parts;
}

const HAS = new Map(
  Object.entries(NAMES).map(([path, names]) => [path, new Set(names.split(" "))]),
);

/** Folders never entered. */
const SKIPPED = new Set(["node_modules", ".pairz", ".copilotz", ".git", "dist", "coverage"]);
const CODE = /\.[cm]?[jt]sx?$/;
/** Lockfiles: other packages' names, never prose to fix. */
const LOCKS = /^(?:package-lock\.json|deno\.lock|bun\.lockb?|pnpm-lock\.yaml|yarn\.lock)$/;
const CHANGELOG = /^changelog/i;
const BINARY =
  /\.(?:png|jpe?g|gif|ico|webp|avif|svg|woff2?|ttf|otf|pdf|zip|gz|tgz|wasm|db|sqlite)$/i;

/**
 * Pairz's package as an app names it (or Copilotz, its old name), then the entry point:
 * `pairz/`, `@pairz/pairz/`, `jsr:@pairz/pairz@^1.0.0/`, `npm:pairz@1/`…
 */
const PAIRZ =
  /^((?:jsr:\/?|npm:)?(?:@pairz\/pairz|@copilotz\/copilotz|pairz|copilotz)(?:@[^/]+)?\/)(.+)$/;
/** `@pairz/directory`, as an app names it. */
const DIRECTORY = /^(?:jsr:\/?|npm:)?@(?:pairz|copilotz)\/directory(?:@[^/]+)?$/;
/** `@pairz/directory/contract`, as an app names it: the package, then the entry. */
const DIRECTORY_CONTRACT =
  /^((?:jsr:\/?|npm:)?@(?:pairz|copilotz)\/directory(?:@[^/]+)?\/)contract$/;
/** What `@pairz/directory/contract` was through 1.0.0-rc.97, the browser half: `/web`'s now. */
const DIRECTORY_WEB = new Set(
  "answerOrgInvite arrived asStaff ConsoleOrg consoleOrgs createGiftCode createOrg currentOrg deleteOrg enterOrg exportOrgUrl GiftCode giftCodes loadOrgs moveOrg Org OrgInvite orgName Orgs OrgsState reenter refreshOrgs revokeGiftCode Switching updateOrg useOrgs useSwitching"
    .split(" "),
);
/** What's left to say, in prose: an old entry point (a version between, too), or an old name. */
const LEFT =
  /\b(?:pairz|copilotz)(?:@[^/\s"'`]+)?\/features\/(?:agents|access|interfaces|compute|billing)\b|\b(?:usageFeature|terminalFeature|accessTerminal|chatChannelsPtBR|AccountProfile|WhatsAppSection)\b|\bdirectory\.member\b/;

/** `access`: the features it was, in order. */
const ACCESS = ["spaces", "identity", "contacts"];

/** Where a name went: the specifier to import it from, and its name there. */
export type Target = { spec: string; name: string };
/**
 * An old module's names: where each went (none for a name it never had; several for one that
 * became several, `access`), and the one place all of them went, if they did, under their names.
 */
export type Moves = { to: (name: string) => Target[]; whole?: string };

/** Where an old entry point's names went, given its specifier as the app writes it. */
export function pairzMoves(spec: string): Moves | undefined {
  // The directory's browser half, from its contract to its web entry; the contract's own stay.
  const contract = DIRECTORY_CONTRACT.exec(spec);
  if (contract) {
    return {
      to: (name) => [{ spec: DIRECTORY_WEB.has(name) ? `${contract[1]}web` : spec, name }],
    };
  }
  const m = PAIRZ.exec(spec);
  const moved = m ? MOVED[m[2]] : undefined;
  if (!m || !moved) return undefined;
  const at = (path: string) => m[1] + path;
  return {
    to: (name) => {
      if (m[2] === "features/access" && name === "access") {
        return ACCESS.map((feature) => ({ spec: at(`features/${feature}`), name: feature }));
      }
      const exact = moved.exact?.[name];
      if (exact) return [{ spec: at(exact[0]), name: exact[1] }];
      const to = moved.to.find((path) => HAS.get(path)!.has(name));
      return to ? [{ spec: at(to), name }] : [];
    },
    whole: moved.to.length === 1 && !moved.exact ? at(moved.to[0]) : undefined,
  };
}

/** Code with its comments, strings and regular expressions blanked: the same length and lines. */
const blank = (parts: Part[]) =>
  parts.map((part) =>
    part.kind === "code"
      ? part.text
      : part.text.replace(/[^\n]/g, part.kind === "comment" ? " " : "_")
  ).join("");

const IMPORT =
  /(?<![\w$.])import\s+(type\s+)?((?:[\w$]+\s*,\s*)?(?:\{[^}]*\}|\*\s*as\s+[\w$]+)|[\w$]+)\s*from\s*(["'])([^"'\n]*)\3[ \t]*;?/dg;
const EXPORT =
  /(?<![\w$.])export\s+(type\s+)?(\*(?:\s*as\s+[\w$]+)?|\{[^}]*\})\s*from\s*(["'])([^"'\n]*)\3[ \t]*;?/dg;
/** `import("…")`, and `import "…"`. */
const LOADS = /(?<![\w$.])import\s*(\(\s*)?(["'])([^"'\n]*)\2/dg;
const WORD = /(?<![\w$.])[A-Za-z_$][\w$]*(?![\w$])/g;

type Item = { type: string; name: string; local: string };
/** An item as an import says it: `type A`, `b as c`. */
const nameOf = (i: Item) => i.type + (i.name === i.local ? i.name : `${i.name} as ${i.local}`);
type Statement = {
  kind: "import" | "export";
  start: number;
  end: number;
  type: string;
  /** A default import's local name. */
  def?: string;
  /** `* as ns`, or `*`. */
  star?: string;
  items: Item[];
  spec: string;
  quote: string;
  semi: string;
};

/** The names in `{ a, type B, c as d }`, or undefined when it says something else. */
function itemsOf(braces: string): Item[] | undefined {
  const items: Item[] = [];
  for (const part of braces.slice(1, -1).split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = /^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(part);
    if (!m) return undefined;
    items.push({ type: m[1] ? "type " : "", name: m[2], local: m[3] ?? m[2] });
  }
  return items;
}

/** Every `import … from` and `export … from` in the code, read from its blanked text. */
function statementsOf(source: string, code: string): Statement[] {
  const out: Statement[] = [];
  for (const [kind, pattern] of [["import", IMPORT], ["export", EXPORT]] as const) {
    for (const m of code.matchAll(pattern)) {
      const [start, end] = m.indices![4]!;
      const clause = m[2].trim();
      const statement: Statement = {
        kind,
        start: m.index!,
        end: m.index! + m[0].length,
        type: m[1] ? "type " : "",
        items: [],
        spec: source.slice(start, end),
        quote: m[3],
        semi: m[0].trimEnd().endsWith(";") ? ";" : "",
      };
      const star = /^(?:([\w$]+)\s*,\s*)?(\*(?:\s*as\s+[\w$]+)?)$/.exec(clause);
      const named = /^(?:([\w$]+)\s*,\s*)?(\{[^}]*\})$/.exec(clause);
      if (star) {
        statement.def = star[1];
        statement.star = star[2].replace(/\s+/g, " ");
      } else if (named) {
        const items = itemsOf(named[2]);
        if (!items) continue;
        statement.def = named[1];
        statement.items = items;
      } else if (kind === "import" && /^[\w$]+$/.test(clause)) statement.def = clause;
      else continue;
      out.push(statement);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** One statement, on one line if it fits in 100 characters. */
function written(
  s: Pick<Statement, "kind" | "type" | "quote" | "semi"> & {
    def?: string;
    star?: string;
    names: string[];
    spec: string;
  },
): string {
  const head = `${s.kind} ${s.type}`;
  const from = ` from ${s.quote}${s.spec}${s.quote}${s.semi}`;
  const lead = [s.def, s.star].filter(Boolean).join(", ");
  if (!s.names.length) return head + lead + from;
  const one = `${head}${lead ? lead + ", " : ""}{ ${s.names.join(", ")} }${from}`;
  if (one.length <= 100) return one;
  return `${head}${lead ? lead + ", " : ""}{\n${s.names.map((n) => `  ${n},\n`).join("")}}${from}`;
}

const lineAt = (text: string, index: number) => text.slice(0, index).split("\n").length;

/** Renames a word in code (not after a `.`), leaving comments and strings as they are. */
function renamed(text: string, from: RegExp, to: string): string {
  return lex(text).map((part) => part.kind === "code" ? part.text.replace(from, to) : part.text)
    .join("");
}

/** A name as a pattern for its uses: not after a `.` but a spread's `...`, not part of another. */
const use = (name: string) =>
  new RegExp(
    `(?<![\\w$])(?:(?<=\\.\\.\\.\\s*)|(?<!\\.))${name.replace(/\$/g, "\\$")}(?![\\w$])`,
    "g",
  );

/** The bracket around `at` in blanked code (`(`, `[` or `{`), and where it closes. */
function around(code: string, at: number): { open: string; close: number } | undefined {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (")]}".includes(code[i])) depth++;
    else if ("([{".includes(code[i]) && depth-- === 0) {
      for (let j = at, inner = 0; j < code.length; j++) {
        if ("([{".includes(code[j])) inner++;
        else if (")]}".includes(code[j]) && inner-- === 0) return { open: code[i], close: j };
      }
      return { open: code[i], close: code.length };
    }
  }
}

/**
 * Whether `name` at `at` in blanked code may be something besides a use of what's imported, where
 * renaming it could change what the file means: a declaration or a parameter of its own (another
 * scope's), a key or a shorthand property, an `export { … }`'s name.
 */
function mayBeOwn(code: string, at: number, name: string): boolean {
  const before = code.slice(0, at), after = code.slice(at + name.length);
  const bracket = around(code, at);
  const closed = bracket ? code.slice(bracket.close + 1) : "";
  return /\b(?:const|let|var|function|class|interface|type|enum)\s+$/.test(before) ||
    /^\s*\??\s*:(?!:)/.test(after) || /^\s*=(?!=)/.test(after) ||
    (bracket?.open === "{" && /[{,]\s*$/.test(before) && /^\s*[},(]/.test(after)) ||
    (bracket?.open === "(" && /[(,]\s*(?:\.\.\.\s*)?$/.test(before) &&
      /^\s*(?::[^;{}]*)?(?:=>|\{)/.test(closed)) ||
    (bracket?.open === "[" && /^\s*=(?!=)/.test(closed));
}

/** Whether `name` at `at` in blanked code is spread into an array: `[...access]`, `[a, ...access]`. */
const spreadInArray = (code: string, at: number, name: string) =>
  /\.\.\.\s*$/.test(code.slice(0, at)) && /^\s*[,\]]/.test(code.slice(at + name.length)) &&
  around(code, at)?.open === "[";

export type Said = { line: number; text: string };

/**
 * A code file with its imports of old modules moved (`moves` says where a specifier's names went),
 * its renamed names renamed, `access` and `directory.member` rewritten; and what's for a person.
 */
export function rewrite(
  source: string,
  moves: (spec: string) => Moves | undefined = pairzMoves,
): { text: string; said: Said[] } {
  const code = blank(lex(source));
  const statements = statementsOf(source, code);
  const said: Said[] = [];
  const say = (index: number, text: string) => said.push({ line: lineAt(source, index), text });

  // What the file says besides its imports: a name it uses is taken.
  let rest = code;
  for (const s of statements) {
    rest = rest.slice(0, s.start) + " ".repeat(s.end - s.start) + rest.slice(s.end);
  }
  const used = new Set(
    [...rest.matchAll(WORD)].filter((m) =>
      !/^\s*:(?!:)/.test(rest.slice(m.index! + m[0].length)) ||
      !/[{,]\s*$/.test(rest.slice(0, m.index!))
    ).map((m) => m[0]),
  );
  const imported = new Set(
    statements.filter((s) => s.kind === "import").flatMap((s) => [
      ...s.items.map((i) => i.local),
      ...s.def ? [s.def] : [],
    ]),
  );
  const taken = (name: string) => used.has(name) || imported.has(name);
  /** Where the code uses `local`, outside import and export statements: spread too. */
  const usesOf = (local: string) => [...rest.matchAll(use(local))].map((m) => m.index!);

  const edits: { start: number; end: number; text: string }[] = [];
  /** What the rewritten imports bring in: a local name, from where. */
  const brought = new Map<string, string>();
  for (const s of statements) {
    if (s.kind !== "import" || moves(s.spec)) continue;
    for (const local of [...s.items.map((i) => i.local), ...s.def ? [s.def] : []]) {
      brought.set(local, s.spec);
    }
  }
  for (const s of statements) {
    const moved = moves(s.spec);
    if (!moved) continue;
    const indent = /[ \t]*$/.exec(source.slice(0, s.start))![0];
    if (s.star) {
      if (moved.whole) edits.push({ ...s, text: written({ ...s, names: [], spec: moved.whole }) });
      else {say(
          s.start,
          `\`${s.kind} ${s.star} from "${s.spec}"\`: its names are in several entry points now`,
        );}
      continue;
    }
    // Each new entry point's names, in the order they come.
    const groups = new Map<string, { def?: string; names: string[] }>();
    const add = (spec: string, name: string, local = name, type = "") => {
      const seen = brought.get(local);
      if (seen === spec) return; // brought in already, from there
      if (seen) say(s.start, `\`${local}\` comes from both ${seen} and ${spec}`);
      if (s.kind === "import") brought.set(local, spec);
      const group = groups.get(spec) ?? groups.set(spec, { names: [] }).get(spec)!;
      if (s.kind === "import" && name === "default") group.def = local;
      else group.names.push(type + (name === local ? name : `${name} as ${local}`));
    };
    const left: Item[] = [];
    /** What the file had from it that's declared after it now: `const access = [...]`. */
    const declared: string[] = [];
    const items = [...s.def ? [{ type: "", name: "default", local: s.def }] : [], ...s.items];
    // Every name where it was (the directory's contract's own): left as written.
    const stays = (name: string) =>
      moved.to(name).every((t) => t.spec === s.spec && t.name === name);
    if (items.every((item) => stays(item.name))) continue;
    for (const item of items) {
      const to = moved.to(item.name);
      if (!to.length) {
        say(
          s.start,
          `\`${item.name}\` isn't in any entry point of Pairz now: left importing "${s.spec}"`,
        );
        left.push(item);
      } else if (to.length > 1) {
        if (s.kind === "export") {
          say(s.start, `\`export { ${item.name} }\`: it's ${to.map((t) => t.name).join(", ")} now`);
          left.push(item);
          continue;
        }
        // A name the file declares itself is imported as `<name>Feature`.
        const locals = to.map((t) => {
          const local = used.has(t.name) && !imported.has(t.name) ? `${t.name}Feature` : t.name;
          if (local !== t.name) {
            say(s.start, `\`${t.name}\` is a name the file uses already: imported as \`${local}\``);
          }
          add(t.spec, t.name, local, item.type);
          return local;
        });
        // `...access` in an array is its features, when every use is one; else it's the array.
        const uses = usesOf(item.local);
        if (uses.every((at) => spreadInArray(rest, at, item.local))) {
          for (const at of uses) {
            const start = at - /\.\.\.\s*$/.exec(rest.slice(0, at))![0].length;
            edits.push({ start, end: at + item.local.length, text: locals.join(", ") });
          }
        } else {
          declared.push(`const ${item.local} = [${locals.join(", ")}];`);
          say(
            s.start,
            `\`${item.local}\` is \`[${locals.join(", ")}]\`, declared after the import: ` +
              `its uses are as written, to check`,
          );
        }
      } else {
        const [t] = to;
        const uses = usesOf(item.local);
        if (t.name === item.name) add(t.spec, t.name, item.local, item.type);
        else if (s.kind === "export" || item.local !== item.name || taken(t.name)) {
          add(t.spec, t.name, item.local, item.type);
        } else if (uses.some((at) => mayBeOwn(rest, at, item.local))) {
          // Where a rename could change what the file means, the import keeps the old name.
          say(
            s.start,
            `\`${item.name}\` is \`${t.name}\` now: imported as \`${t.name} as ${item.name}\`, ` +
              `as the file has it where a rename could change what it means (a key, an export's ` +
              `name, a declaration of its own)`,
          );
          add(t.spec, t.name, item.local, item.type);
        } else {
          for (const at of uses) {
            edits.push({ start: at, end: at + item.name.length, text: t.name });
          }
          add(t.spec, t.name, t.name, item.type);
        }
      }
    }
    const lines = [...groups].map(([spec, group]) =>
      written({ ...s, def: group.def, names: group.names, spec })
    );
    if (left.length) {
      const def = left.find((i) => i.name === "default" && s.kind === "import")?.local;
      const names = left.filter((i) => i.local !== def).map(nameOf);
      lines.push(written({ ...s, def, names, spec: s.spec }));
    }
    if (declared.length) lines.push("", ...declared);
    edits.push({ ...s, text: lines.join(`\n${indent}`) });
  }

  // `import("…")` and `import "…"` of an old module: moved when its names all went to one place.
  for (const m of code.matchAll(LOADS)) {
    const [start, end] = m.indices![3]!;
    const spec = source.slice(start, end);
    const moved = moves(spec);
    if (!moved || statements.some((s) => s.start <= m.index! && m.index! < s.end)) continue;
    if (moved.whole) edits.push({ start, end, text: moved.whole });
    else {say(
        m.index!,
        `\`import${m[1] ? "(" : " "}"${spec}"${
          m[1] ? ")" : ""
        }\`: its names are in several entry points now`,
      );}
  }

  let text = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
  }

  // `directory.member(dir, org)` is `directoryMember(dir, org)`, imported beside `directory`.
  const now = blank(lex(text));
  for (const s of statementsOf(text, now).reverse()) {
    if (s.kind !== "import" || !DIRECTORY.test(s.spec)) continue;
    const local = s.items.find((i) => i.name === "directory" && !i.type)?.local ?? s.def;
    if (!local || s.items.some((i) => i.name === "directoryMember")) continue;
    const member = new RegExp(`(?<![\\w$.])${local}\\s*\\.\\s*member(?![\\w$])`, "g");
    if (!member.test(now)) continue;
    const names = [...s.items.map(nameOf), "directoryMember"];
    text = text.slice(0, s.start) + written({ ...s, names }) + text.slice(s.end);
    text = renamed(text, member, "directoryMember");
  }
  return { text, said: said.sort((a, b) => a.line - b.line) };
}

/** Every file under `dir`, but in skipped folders. */
function filesIn(dir: string): string[] {
  const out: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : 1)) {
    if (SKIPPED.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesIn(path));
    else if (entry.isFile()) out.push(path);
  }
  return out;
}

/** `path:line: …` entries, by path, then line. */
const byPlace = (a: string, b: string) => {
  const [, pa, la] = /^(.*?):(\d+):/.exec(a)!;
  const [, pb, lb] = /^(.*?):(\d+):/.exec(b)!;
  return pa < pb ? -1 : pa > pb ? 1 : Number(la) - Number(lb);
};
const posix = (path: string) => path.split(sep).join("/");

export type Result = {
  /** Files whose code changed, relative to the app. */
  rewritten: string[];
  /** What it couldn't do, for a person (`path:line: what`). */
  said: string[];
  /** Every old entry point or name left, in code or prose (`path:line: text`). */
  remaining: string[];
};

/** Moves an app's imports to each feature's own entry point: dry (nothing written) unless `write`. */
export function migrate(app: string, options: { write?: boolean } = {}): Result {
  const root = resolve(app);
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`${app} isn't a folder`);
  }
  const rewritten: string[] = [];
  const said: string[] = [];
  const remaining: string[] = [];
  for (const file of filesIn(root)) {
    const name = basename(file);
    if (CHANGELOG.test(name) || BINARY.test(name) || name.startsWith(".env")) continue;
    const source = readFileSync(file, "utf8");
    if (source.includes("\u0000")) continue;
    const at = posix(relative(root, file));
    let text = source;
    if (CODE.test(name)) {
      const out = rewrite(source);
      text = out.text;
      said.push(...out.said.map((s) => `${at}:${s.line}: ${s.text}`));
      if (text !== source) {
        rewritten.push(at);
        if (options.write) writeFileSync(file, text);
      }
    }
    if (LOCKS.test(name)) continue;
    text.split("\n").forEach((line, i) => {
      if (LEFT.test(line)) remaining.push(`${at}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
  return { rewritten, said: said.sort(byPlace), remaining: remaining.sort(byPlace) };
}

/** What a run says. */
export function report(result: Result, dry: boolean): string {
  const out = [
    `${dry ? "Would rewrite" : "Rewrote"} (${result.rewritten.length}):`,
    ...result.rewritten.map((f) => `  ${f}`),
  ];
  if (result.said.length) {
    out.push(`For a person (${result.said.length}):`, ...result.said.map((s) => `  ${s}`));
  }
  out.push(
    `Still says an old entry point or name (${result.remaining.length}), for a person to fix:`,
    ...result.remaining.map((r) => `  ${r}`),
    "",
    "An import that pins Pairz's version (`jsr:@pairz/pairz@1.0.0-rc.97/…`, an import map's) " +
      "needs 1.0.0-rc.98 or later: the new entry points aren't in older versions.",
    `${dry ? "Would change" : "Changed"} ${result.rewritten.length} files.` +
      (dry ? " Nothing written: run it without --dry-run." : " Now run `pairz gen`."),
  );
  return out.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const app = args.find((a) => !a.startsWith("--"));
  if (!app) {
    console.error("Usage: node themes-to-features.ts <app folder> [--dry-run]");
    process.exit(1);
  }
  try {
    console.log(report(migrate(app, { write: !dry }), dry));
  } catch (error) {
    console.error(`themes-to-features: ${(error as Error).message}`);
    process.exit(1);
  }
}
