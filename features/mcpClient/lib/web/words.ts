/**
 * The words of MCP client's web front end (the Integrations lists, an
 * integration's own screen, installing, setting up and connecting one, and
 * the composer's "Can use"), in English. An app gives its own under
 * `mcpClient.<key>`.
 */
import { defineWords } from "../../../../hosts/web/words.ts";

export const say = defineWords("mcpClient", {
  // Titles and where an integration works
  integrations: "Integrations",
  integrationsNote:
    "Apps your agents use: installed for everyone, for a space, or connected with your own account.",
  personal: "Personal",
  everyone: "Everyone in your organization",

  // Where one stands (lib/status.ts)
  stateReady: "Ready",
  stateReadyAs: "Ready · as {name}",
  stateReadyAsYou: "Ready · as you",
  stateNeedsYou: "Needs you",
  stateNeedsSetup: "Needs setup",
  stateSignIn: "Sign in again",
  stateWaitingManager: "Waiting for a manager",
  stateWaitingAdmin: "Waiting for an admin",
  waitingManagerNote: "A manager of this space sets it up. Until then, agents can't use it.",
  waitingAdminNote:
    "Your organization's admins set it up, or approve it. Until then, agents can't use it.",
  needsSetupNote:
    "It needs a client of your own, registered at its sign-in server, before anyone can sign in.",

  // How one is used (its mode)
  modeEach: "Each person signs in",
  modeEachLets: "Everyone connects their own account. Agents act as whoever asked.",
  modeSpace: "One account for the space",
  modeSpaceLets: "A manager connects a team or bot account once. Everyone's agents here use it.",
  modeNone: "No sign-in",
  modeNoneLets: "For apps that answer anyone, like a public search. Nobody signs in.",

  // Actions
  connect: "Connect",
  connectForSpace: "Connect for the space",
  turnOn: "Turn on",
  setUp: "Set up",
  signInAgain: "Sign in again",
  finishSignIn: "Finish sign-in",
  install: "Install",
  installForEveryone: "Install for everyone",
  connectApp: "Connect an app",
  checkTools: "Check for new tools",
  disconnect: "Disconnect",
  uninstall: "Uninstall",
  editSetup: "Change setup",
  cancel: "Cancel",
  save: "Save",
  done: "Done",
  tryAgain: "Try again",
  open: "Open {name}",
  moreFor: "More for {name}",

  // The list
  search: "Search integrations",
  noMatch: "Nothing matches “{words}”.",
  emptySpaceTitle: "No integrations in this space yet",
  emptySpaceManager:
    "Install the apps this space works in. Choose whether each person signs in, the space shares one account, or nobody signs in.",
  emptySpaceMember:
    "A manager of this space installs integrations. Your own apps, from Profile, work here too.",
  emptyMineTitle: "Connect the apps you work in",
  emptyMine:
    "Linear, Notion, your company's tools: connect an app and your agents can look things up and get work done in it, as you.",
  emptyOrgTitle: "Nothing installed for everyone yet",
  emptyOrgAdmin:
    "Install the apps every space should have. Each person still signs in with their own account, unless nobody needs to.",
  emptyOrgMember: "Your organization's admins install integrations for everyone.",
  orgIntro:
    "Integrations for everyone in your organization, in every space. Only its owners and admins change these.",
  spaceIntro: "What agents here can use, and as whom.",
  personalTitle: "Personal uses your own accounts",
  personalNote:
    "There's nothing to install here: it's just you. Your accounts live in Settings → Integrations, and work here and in any space that installs the integration.",
  openAccounts: "Open your accounts",
  mineIntro: "Your accounts, and what's installed for everyone. Only your turns use your sign-in.",
  loadFailed: "Integrations couldn't load. Try again in a moment.",
  couldntLoad: "Couldn't load",
  inSpace: "In {space}",
  toolsOn: "{on} of {count} tools on",
  noTools: "No tools listed",

  // One integration's screen
  tools: "Tools",
  toolUse: "{name}: let agents use it",
  readsOnly: "Reads only",
  changesThings: "Can change things · asks first",
  address: "Address",
  howUsed: "How it's used",
  account: "Account",
  notFound: "That integration isn't here anymore.",
  reasonRevoked: "{name} ended this sign-in. Sign in again to keep using it.",
  reasonExpired: "{name}'s sign-in ran out and can't renew itself. Sign in again to keep using it.",
  reasonChanged: "{name}'s address or client changed. Sign in again to keep using it.",
  reasonSignedOut: "{name} wants a sign-in before agents can use it.",

  // What the person lets agents do without asking, and what one asks
  allowedTitle: "What you let agents do without asking",
  allowedUse: "{agent} may use {tool}",
  allowedAlways: "in any conversation",
  allowedThread: "in one conversation",
  allowedRoutine: "when your routine runs",
  takeBack: "Take back",
  wantsToUse: "{agent} wants to use {tool} in {app}",
  inSideThread: "in a side thread",
  wouldGive: "What it would send",

  // On an agent's page: which it may use
  agentApps: "Integrations",
  agentAppsChange: "Change",
  agentAppsAll: "All those the person it works for has connected",
  agentAppsListed: "Only these",
  agentAppsNone: "None: it uses no integration.",
  agentAppsNothing: "Nothing is installed here yet.",
  agentAppsElsewhere: { one: "And {count} you don't see.", other: "And {count} you don't see." },
  agentOutside:
    "This agent came from outside: it uses only what's listed here, and reaches nobody's Personal space and no computer.",

  // Outcomes
  connected: "Connected",
  connectedNote: "Agents can use its tools now. Switch off any you'd rather they didn't use.",
  signInFailed: "That sign-in didn't finish",
  signInFailedNote: "Nothing was connected. Try again, and choose Allow on the app's page.",
  pendingNote:
    "Your organization approves new integrations first. It's waiting for an admin; it can be connected once they say yes.",
  failedAction: "That didn't work. Try again.",
  unsafeSignIn: "That app sent a sign-in address that isn't safe to open.",

  // Installing (and connecting one by its address)
  installTitle: "Install an integration",
  installForEveryoneTitle: "Install for everyone",
  connectTitle: "Connect an app",
  connectNote: "You'll sign in on the app's own page. Your password never comes here.",
  installNote:
    "Its address is its MCP server's. Choose how people use it; you can change it later.",
  serverAddress: "Server address",
  serverAddressHint: "The app's MCP address, like https://mcp.linear.app/mcp",
  name: "Name",
  nameHint: "How you and your agents call it. Optional.",
  apiKey: "It uses an API key instead of a sign-in",
  apiKeyField: "API key",
  keyTitle: "Connect {name} with your key",
  keyNote: "It takes an API key. Make one in the app, and paste it here.",
  signInInstead: "Sign in instead",
  sealedHint: "Kept sealed; nobody sees it again, agents included.",
  continueSignIn: "Continue to sign in",
  advanced: "Advanced: your own OAuth client",
  advancedNote:
    "For an app that registers no outside apps by itself, like Google Workspace. Create an OAuth client (a web application) in its developer console, with this redirect URI:",
  installedNote: "{name} is installed. Everyone it's for can connect their own account now.",
  turnedOnNote: "{name} is on: agents can use it now.",
  notAddress: "That isn't a web address. It starts with https://",
  useHttps: "Use the app's https:// address.",
  installFailed: "Couldn't install it. Check the address, and that it's an MCP server.",

  // Setting one up: its own client
  setupTitle: "Set up {name}",
  setupNote:
    "Create an OAuth client (a web application) in the app's developer console, with this redirect URI. Changing it signs everyone out of {name} until they sign in again.",
  setupNoClients:
    "This app registers no outside apps by itself. Set it up with a client of your own first.",
  clientId: "Client ID",
  clientIdHint: "Your own OAuth client. Leave empty to let the app decide.",
  clientSecret: "Client secret",
  clientSecretSaved: "One is saved, and never shown. Leave this empty to keep it.",
  saved: "Saved",
  copy: "Copy",

  // Confirming
  disconnectTitle: "Disconnect {name}?",
  disconnectMine:
    "Your agents stop using it, and your sign-in is deleted. You can connect it again any time.",
  disconnectShared:
    "Everyone's agents here stop using it, and its sign-in is deleted. It can be connected again any time.",
  uninstallTitle: "Uninstall {name}?",
  uninstallNote:
    "Removes it, its setup and every sign-in to it, everyone's. Agents stop using it. Install it again to use it.",

  // The org's page, for its owners and admins (org.tsx)
  policyTitle: "Spaces' own integrations",
  policyHint: "Whether a space's managers install integrations for their space.",
  policyApproval: "An admin approves each one first",
  policyAllowed: "Space managers install them freely",
  policyOff: "Off: only what's installed for everyone",
  waitingYes: "Waiting for your yes",
  askedBy: "{name} asked, for {space}",
  existingNote:
    "Connected before integrations were installed: it works until you approve or decline it.",
  approve: "Approve",
  decline: "Decline",

  // The composer: what this message can use
  canUse: { one: "Can use {count}", other: "Can use {count}" },
  needYou: { one: "+{count} needs you", other: "+{count} need you" },
  canUseTitle: "What agents can use",
  canUseTitleIn: "What agents can use in {space}",
  canUseNote: "For this message: the integrations and skills here, and as whom each acts.",
  canUseSearch: "Search what agents can use",
  skills: "Skills",
  connectChip: "{name} · connect",
  chipAs: "{name} · {as}",
  you: "you",
  connectYours: "Connect your account",
});
