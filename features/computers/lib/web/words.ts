/**
 * The words of computers' web front end, in English: so far, a person's
 * plans (Your plans on Your AI, what each computer of theirs runs, the connect flow, the
 * welcome's step, and the palette's), a computer's Files tab (its folders, uploading to
 * them, why an upload didn't go), an agent's calls that move a file
 * between a chat and a computer, and publishing a preview (its name, its
 * addresses, its custom domains). An app gives its own under
 * `computers.<key>`. With tiers, a plan's name is what they list (in the
 * app's words: `text.<English>`); without, the providers'
 * (resources/provider.ts): "Claude plan", "ChatGPT plan, through Codex",
 * "Google AI plan, through Antigravity".
 */
import { defineWords } from "../../../../hosts/web/words.ts";

export const say = defineWords("computers", {
  // A space's Computers, and their environment (resources/web/tabs.ts)
  computersTab: "Computers",
  variablesTab: "Variables",
  // The org's Computers and Apps: every space's
  orgNone: "No computers yet",
  orgNoneAbout:
    "A computer is in a space, where its agents run commands, files and jobs on it. Add one, and say which space it's for.",
  addComputer: "Add a computer",
  addWhere: "Add a computer to which space?",
  findSpace: "Find a space",
  // What its owner does with a computer, from any of its spaces
  rename: "Rename…",
  renameTitle: "Rename {computer}",
  renameNew: "Its new name",
  renameTo: "Rename it “{name}”",
  shareWith: "Share with another space…",
  shareWithTitle: "Share {computer} with…",
  putHere: "Put it in your Personal space",
  // What's on a computer, as tabs (`terminal` is below, with a person's own)
  jobs: "Jobs",
  files: "Files",
  previews: "Previews",
  previewsNone: "No previews yet",
  previewsNoneAbout:
    "A preview is an address to open what a job serves. Make one from a job that serves a port, or ask an agent to.",
  openApp: "Open in Apps",
  takeAway: "Take it away",
  // A space's Apps: what was published from its computers, one row each; and an app's own screen
  apps: "Apps",
  appsNone: "No apps yet",
  appsNoneAbout:
    "Publish a preview, or ask an agent to, and it shows up here with its logs and variables. Previews are in Computers.",
  appPublished: "Published by {name} · {time}",
  appGone: "That app isn't published anymore.",
  appOpen: "Open",
  appMore: "{name}: more",
  appParts: "Parts of {name}",
  appLogs: "Logs",
  appLogsEditors: "Its logs are for those who can write in this space.",
  appNoJob:
    "No job on {computer} serves it now, so there are no logs. Start one from Computers, in Jobs.",
  appVariables: "Variables",
  appVariablesAbout:
    "It runs with all of this space's variables, and starts again when one changes.",
  // A computer opened from the list that has left the space since
  deskGone: "That computer isn't in this space anymore.",
  // The plans' CLIs, and the plans as the app's own computers name them (without tiers to list them)
  claudeCli: "Claude Code",
  codexCli: "Codex",
  antigravityCli: "Antigravity",
  claudeTitle: "Claude plan",
  codexTitle: "ChatGPT plan, through Codex",
  antigravityTitle: "Google AI plan, through Antigravity",
  grokCli: "Grok Build",
  grokTitle: "Grok plan",
  cursorCli: "Cursor",
  cursorTitle: "Cursor plan",

  // Your plans, on Your AI
  plansTitle: "Your plans",
  plansAbout: "Your agents run on AI plans you already pay for, instead of the app's models. " +
    "Connect each one once, and it works in every conversation and space here.",
  plansPrivate: "Sign-ins stay on your computers, or sealed on the server: nobody else sees them.",
  checkFailed: "Couldn't check your computers: {why}",
  connect: "Connect",
  fix: "Fix",
  signOutOn: "Sign out on {computer}",
  signOutServer: "Disconnect {plan}",
  signOutFailed: "Couldn't sign out of {computer}: {why}",
  moreFor: "More for {plan}",
  cardReadyServer: "Connected as {account}, on the server: always ready.",
  cardReady: "Running on {computer} ({state}).",
  cardReadyBackup: "Running on {computer} ({state}), with {backup} ready as backup.",
  cardOnline: "online",
  cardAsleep: "asleep: it wakes when your agents need it",
  cardAway: {
    one: "Signed in on {computers}, which is off. Your agents use the app's models until it's on.",
    other:
      "Signed in on {computers}, which are off. Your agents use the app's models until one is on.",
  },
  cardReconnect: "{plan} needs you to sign in again.",
  // A plan's row: what it pays for; that it needs a computer of theirs on
  planPays: "Pays for {models} models",
  planAway: "Needs one of your computers on",
  cardOff: "Not connected: your agents use the app's models.",
  cardLimited:
    "At its limit since {time}: your agents use your next plan, or the app's models, until it resets.",
  cardLimitedUntil:
    "{model} is at its limit until {time}: your agents use your next plan, or the app's models, for it until then.",

  // A person's own computers, in their Personal space: what each runs
  yoursServes: "Runs {plans}",
  yoursServesNone: "No plans signed in here",
  yoursIn: "In {spaces}",
  yoursAlsoIn: "Also in {spaces}",
  terminal: "Terminal",
  online: "Online",
  offline: "Offline",

  // Lists, and a computer shared with others' agents
  listPair: "{first} and {second}",
  listMore: "{rest} and {last}",
  shareSignedIn: "{computer} is signed in to your {plan}. Sign out of it first: " +
    "a computer shared with others can't keep plan sign-ins.",
  shareKeptWarning:
    "{space}'s members, and the agents working for them, run commands, start jobs " +
    "and change files on {computer}. They work in a folder of their own, but can read the rest " +
    "of it, its other spaces' folders too. It all runs as you: share it with people you trust.",
  shareOwnWarning: "Agents in {space} run on {computer} as you: they can read everything you " +
    "can on it, including your own sign-ins (Claude Code, Codex, SSH keys). Share it only with " +
    "people you trust.",

  // The connect flow
  flowTitle: "Connect your plans",
  flowConnected: "Connected",
  // Where they run
  flowWhere: "Where should they run?",
  flowWhereAbout: "{plans} run through an app on a computer. We set it up, and keep it up to date.",
  whereCloud: "In the cloud",
  whereCloudAbout:
    "Always ready. It sleeps when your agents aren't working, and you pay only while it's awake.",
  recommended: "Recommended",
  whereLocal: "On this computer",
  whereLocalAbout: "Free. Works while this computer is on. Needs one line in your terminal, once.",
  whereNone: "Open this page on your computer to connect it.",
  making: "Making your cloud computer…",
  makeFailed: "Couldn't make your cloud computer: {why}",
  // The checklist
  lineComputer: "{computer} is ready",
  lineWaking: "Waking {computer}… (about 30 seconds)",
  lineGetting: "Getting {computer} ready…",
  lineInstalling: "Installing {cli} on {computer}…",
  lineTesting: "Asking it a short question…",
  lineAnswered: "It answered: “{text}”",
  lineLimit:
    "Connected. Your {plan} is at its limit right now: your agents use it again when it resets.",
  failShared: "{computer} is shared with others' agents, so plans can't run on it.",
  failInstall: "{cli} didn't install on {computer}. What its installer said is below.",
  failWindows: "Install {cli} on {computer} from its terminal, once:",
  orInstall: "Or install it from {computer}'s terminal, then check again:",
  installCommand: "The command that installs {cli}",
  openTerminal: "Open {computer}'s terminal",
  failSignIn: "Signing in to {plan} didn't finish.",
  failTest: "{plan} didn't answer: {why}",
  useCloud: "Use a cloud computer",
  tryAgain: "Try again",
  checkAgain: "Check again",
  flowDone: "Your agents now run on {plans}.",
  // A CLI's sign-in, on a line
  stepSignInHere: "Open the sign-in page, and sign in with the account that has your plan.",
  stepSignInWait: "The sign-in page shows here as soon as {cli} gives it.",
  stepEnterCode:
    "Open the sign-in page, sign in with the account that has your plan, and enter this code there:",
  openSignIn: "Open the sign-in page",
  codeLabel: "The code from the sign-in page",
  copyCode: "Copy the code",
  codeHint: "If the page shows a code once you've signed in, paste it here.",
  codePlaceholder: "Paste the code",
  send: "Send",
  codeSent: "Code sent: finishing…",
  output: "What {cli} says",
  cancel: "Cancel",
  close: "Close",
  done: "Done",

  // The welcome's step
  welcomeNone: "None of these",
  welcomeNoneThen: "Your agents use the app's models.",
  welcomeConnect: "Connect them",
  welcomeLater: "You can connect them later, in Your AI.",

  // The command palette
  paletteGroup: "General",
  paletteConnect: "Connect your {plan}",
  paletteKeywords:
    "plan, subscription, sign in, computer, Claude, ChatGPT, Codex, Gemini, Google, Grok, Cursor",

  // A computer's Files tab: a folder at a time
  filesWhere: "Where in the folder",
  filesOn: "{folder}, on {computer}",
  filesIn: "In {folder}",
  filesFilter: "Filter",
  filesFilterLabel: "Filter this folder",
  filesRefresh: "Refresh",
  filesUpTo: "Up to {folder}",
  filesEmpty: "Nothing here yet",
  filesEmptyText: "What you and your agents make in this folder shows up here.",
  filesEmptyDrop:
    "Drop files here to upload them. What you and your agents make in this folder shows up here too.",
  filesNoMatch: "Nothing here matches “{filter}”.",
  filesDownload: "Download {name}",
  filesJustUploaded: "uploaded",
  filesViewOnly: "Only {owner} changes files on {computer} here. You can open and download them.",
  filesItsOwner: "its owner",
  newFile: "New file",
  newFileName: "The new file's name",
  newFilePlaceholder: "notes.md, or src/new.ts",
  newFileMake: "Make the file",

  // Uploading to the folder shown
  upload: "Upload",
  dropTitle: "Drop to upload",
  dropTo: "To {folder} on {computer}",
  uploads: "Uploads",
  uploading: { one: "Uploading {count} file", other: "Uploading {count} files" },
  uploadsDone: { one: "{count} file uploaded", other: "{count} files uploaded" },
  uploadsFailed: { one: "{count} didn't upload", other: "{count} didn't upload" },
  uploadsAsking: { one: "{count} waits for you", other: "{count} wait for you" },
  uploadsLeft: "{size} left",
  uploadsHide: "Hide uploads",
  uploadsCancelAll: "Cancel all",
  uploadCancel: "Cancel uploading {name}",
  uploadOpen: "Open {name}",
  uploadProgressLabel: "Uploading {name}",
  uploadQueued: "Waiting to upload",
  uploadProgress: "{done} of {total}",
  uploadWaking: "Waking {computer}…",
  uploadWaiting: "Waiting for {computer}…",
  uploadFinishing: "Saving on {computer}…",
  uploadDone: "Uploaded",
  uploadDoneAs: "Uploaded as {name}",
  uploadReplaced: "Uploaded in place of the one there",
  uploadAsking: "There's one by this name already",
  uploadCancelled: "Cancelled",
  uploadSkipped: "Skipped: the one there stays",
  uploadIn: "in {folder}",

  // A name that's taken
  replaceTitle: "Replace “{name}”?",
  replaceText: "{folder} already has a file named “{name}”. Replacing it puts yours in its place.",
  replaceThere: "The one there: {size}, changed {time}",
  replaceYours: "Yours: {size}, changed {time}",
  replaceFolderTitle: "There's a folder named “{name}”",
  replaceFolderText:
    "A file can't replace a folder. Upload yours beside it under another name, or skip it.",
  replaceKeepAs: "Keep both uploads yours as “{name}”.",
  replaceAll: {
    one: "Do the same for the other file that's already there",
    other: "Do the same for the other {count} files that are already there",
  },
  replace: "Replace",
  keepBoth: "Keep both",
  skip: "Skip",

  // Folders dropped
  folderDropped:
    "“{name}” is a folder, and folders can't be uploaded. Drop the files in it, or a zip of it.",
  foldersDropped: {
    one: "{count} folder wasn't uploaded: folders can't be. Drop the files in it, or a zip of it.",
    other:
      "{count} folders weren't uploaded: folders can't be. Drop the files in them, or a zip of each.",
  },

  // Why an upload didn't go
  uploadSignedOut: "You're signed out. Sign in again, then try again.",
  uploadForbidden: "You can't change files on this computer.",
  uploadNotFound: "This computer isn't in this space anymore.",
  uploadTooLarge: "It's {size}: a file can be {most} at most.",
  uploadTooLargeHere: "It's {size}: too large to send through this app.",
  uploadOutdated:
    "{computer}'s computer program is too old to take uploads. It updates itself, or its owner updates it: then try again.",
  uploadOffline: "{computer} is offline. Try again once it's on.",
  uploadNoWake: "{computer} didn't wake up in time. Try again.",
  uploadUnavailable: "{computer} couldn't wake up. Try again in a moment.",
  uploadFull: "There's no room left on {computer}'s disk.",
  uploadFolderThere: "There's a folder by that name, and a file can't replace it.",
  uploadInvalid: "That name can't be used here.",
  uploadRestart: "This upload was interrupted and has to start again.",
  uploadNoLength: "The browser didn't say how big it is. Try again.",
  uploadNetwork: "The connection dropped. Try again.",
  uploadFailed: "It didn't upload. Try again.",

  // An agent's call that moves a file between the chat and the computer
  stepSaved: "Saved {file} to {path}",
  stepSaves: "Saves {file} to {path}",
  stepSavesFile: "Saves a file from this chat to {path}",
  stepSavesFolder: "Saves a file from this chat in the space's folder",
  stepSent: "Sent {file}",
  stepSends: "Sends {path} to this chat",

  // What a computer the app keeps costs (the `computer.cost` View)
  costHour: {
    one: "About {price} per hour of work, and it sleeps {count} minute after.",
    other: "About {price} per hour of work, and it sleeps {count} minutes after.",
  },
  costCoversOnce: {
    one: "Your {amount} covers about {count} hour of work, after this month's disk.",
    other: "Your {amount} covers about {count} hours of work, after this month's disk.",
  },
  costCoversMonth: {
    one: "Your {amount} a month covers about {count} hour of work, after the disk.",
    other: "Your {amount} a month covers about {count} hours of work, after the disk.",
  },
  costMonth: "This month: {awake} awake · {price} · disk {disk}",
  costMonthNoDisk: "This month: {awake} awake · {price}",
  costPlan: "Works through your cloud computer: about {price} an hour while it works",
  awakeHours: "{hours}h {minutes}m",
  awakeMinutes: "{minutes}m",

  // Publishing a preview under a name, and its custom domains
  publishMenu: "Publish under a name…",
  unpublishMenu: "Unpublish",
  publishTitle: "Publish under a name",
  publishAbout: "Anyone can open it, signed in or not, at a name of its own. Its job is kept " +
    "running: started again if it stops, and when its computer wakes.",
  publishName: "Name",
  publishNameHint: "3 to 40 lowercase letters, digits and hyphens.",
  publishFree: "{name} is free.",
  publishAt: "It'll be at",
  publishButton: "Publish",
  publishCancel: "Cancel",
  publishedBadge: "Published as {name}",
  publishedAt: "Where {name} is",
  publishedCopy: "Copy {address}",
  domainsTitle: "Custom domains",
  domainsAbout: "A domain of yours can open it too, once its DNS shows it's yours.",
  domainHost: "A domain of yours",
  domainAdd: "Add",
  domainLive: "Live",
  domainWaiting: "Waiting for DNS",
  domainVerify: "Check DNS",
  domainRemove: "Remove {host}",
  domainRecords: "Make these DNS records where the domain is managed, then check DNS:",
  domainType: "Type",
  domainName: "Name",
  domainValue: "Value",
  domainCopy: "Copy the {type} record's value",

  // A space's variables, or the org's (env.tsx): `{whose}` is one of the first ones here
  envPersonal: "your Personal space",
  envWhose: "{space}'s",
  envWhoseAll: "every space's",
  envWhoseTheirs: "its spaces'",
  envWhoseThis: "this space's",
  envCount: { one: "One variable.", other: "{count} variables." },
  envCountSecret: "{count} variables, {secrets} secret.",
  envCountSecrets: { one: "One variable, secret.", other: "{count} variables, all secret." },
  envAbout:
    "Jobs and shells on {space}'s computers start with those given to computers, the agents' too; its published apps get them all.",
  envAboutOrg:
    "Jobs and shells on a space's computers, the agents' too, and its published apps start with what that space has. Personal spaces have only their own.",
  envAdd: "Add a variable",
  envList: "{space}'s variables",
  envListOrg: "Every space's variables",
  envNone: "No variables yet",
  envNoneAbout:
    "Give this space's jobs, shells and apps what they need to run: an API's address, a key. Secrets are sealed when they're saved and never shown again, not even to you; agents see only their names.",
  envNoneAboutOrg:
    "Give every space's jobs, shells and apps what they need to run: an API's address, a key. Secrets are sealed when they're saved and never shown again, not even to you; agents see only their names.",
  envReads:
    "You can see {space}'s variables, and which secrets it has; those who manage it change them.",
  envReadsOrg:
    "You can see your spaces' variables, and which secrets they have; those who manage each space change its own, and the org's owners and admins, what all spaces have.",
  envSeenAbout: "its value, which anything that runs in those spaces can read",
  envYou: "you",
  envSealed: "A secret: sealed, never shown",
  envSecretRead: "A secret",
  envSecretEnding: "A secret, ending {end}",
  envCopy: "Copy {name}'s value",
  envEmpty: "empty",
  envExposed: "Any process on {whose} computers can read it",
  envGiven: "Jobs and shells on {whose} computers get it, and their apps",
  envAppsOnly: "Only published apps get it",
  envBoth: "Computers and apps",
  envApps: "Apps only",
  envChange: "Change {name}",
  envRemove: "Remove {name}",
  envTaken: "There's a {name} already: change that one.",
  envValueNeeded: "Type its value.",
  envNew: "New variable",
  envFor: "For {whose} computers and apps.",
  envSave: "Save",
  envAddIt: "Add it",
  envName: "Name",
  envNameKept: "Its name stays as it is: to rename it, add it again under the new one.",
  envNameRead: "As programs read it: {name}",
  envValue: "Value",
  envKept: "Sealed: leave this empty to keep it, or type a new one.",
  envKeptEnding: "Sealed, ending {end}: leave this empty to keep it, or type a new one.",
  envSealing: "Sealed when it's saved: no one sees it again, not even you.",
  envOpen: "Anyone in the space can see it.",
  envOpenSpaces: "Anyone in the spaces that have it can see it.",
  envKeptValue: "•••••••• (kept as it is)",
  envPaste: "Paste the secret",
  envWhich: "Which spaces have it",
  envWhichAbout: "Anything that runs in those spaces can read it, secret or not.",
  envSecret: "Secret",
  envSecretAbout: "Sealed, never shown again; agents see only its name.",
  envGive: "Give it to {whose} computers",
  envGiveAbout:
    "Jobs and shells started there get it, the agents' too. Published apps always do, and start again with each change.",
  envRisk:
    "Any process on {whose} computers can read it, an agent's command too, and could print it. Leave it off the computers if only apps need it.",
  envLimit:
    "Only published apps are given it. They run on {whose} computers, so a command there that goes looking for it can still find it.",
  envRemoveAsk: "Remove {name}?",
  envRemoveIt: "Remove",
  envRemoveFrom:
    "It goes from {whose} computers and apps. To take it off one space, change who sees it instead.",
  envRemoveAbout:
    "Jobs and shells started from now on won't have it; those running keep it. Published apps that had it start again without it.",
  envNameless: "It needs a name.",
  envNameDigit: "A name can't start with a digit.",
  envNameOnly: "Capital letters, digits and _ only.",
});
