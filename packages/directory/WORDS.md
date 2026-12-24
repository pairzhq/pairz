# @pairz/directory's words

Every word the directory's web front end shows (the org switcher, the org's page, staff's
console), by key, with its English. An app changes any of them with a `words` resource (see
Pairz's README, "Words"). They keep the keys they had in the web shell (`shell.<key>`), beside
the shell's own (Pairz's hosts/web/WORDS.md). `{name}` is a blank; a phrase in braces
`{one, other}` has plural forms, chosen by the `{count}` blank.

Generated: `deno run -A packages/directory/tests/words.ts`.


## directory

| Key | English |
|---|---|
| `directory.personalOrg` | Personal |

## shell

| Key | English |
|---|---|
| `shell.aboutOrg` | About this organization |
| `shell.actions` | Actions |
| `shell.active` | Active |
| `shell.allOrgsConsole` | All orgs (console) |
| `shell.anotherCountry` | Another country |
| `shell.anyVersion` | Any version |
| `shell.approve` | Approve |
| `shell.approveAbout` | Its prices decide what customers pay: read them first. |
| `shell.approveByHandAbout` | Nothing is sent from here. Pay each partner from your bank once you approve, then say here that it was paid. Each partner is paid once this month. |
| `shell.approvedBy` | Approved by {who} {time} |
| `shell.approvedByAt` | {month} · approved by {who} {time} |
| `shell.approvedFor` | Approved: {plugins} |
| `shell.approvedPlugins` | Approved plugins |
| `shell.approvedPluginsHint` | One on each line. Add @ and a version to approve only that one. |
| `shell.approvePayoutsAbout` | The money goes out once you approve, and can't be called back from here. Each partner is paid once this month. |
| `shell.approvePayoutsTitle` | Pay partners for {month}? |
| `shell.approveTotal` | Approve {amount} |
| `shell.approveVersion` | Approve a version |
| `shell.appsDefault` | The app's own |
| `shell.atMost` | At most {count} characters |
| `shell.broughtBy` | from {partner} |
| `shell.broughtByAbout` | The partner whose link brought this org |
| `shell.cancel` | Cancel |
| `shell.cantUndo` | This can't be undone |
| `shell.carriesOver` | Carried over |
| `shell.changePartner` | Change |
| `shell.changePartnerAbout` | Its link and its org stay as they are. A new share counts for payments from now on. |
| `shell.changePartnerTitle` | Change {title} |
| `shell.changePayee` | Change |
| `shell.checkPayouts` | Check now |
| `shell.chooseAnOrg` | Choose an organization |
| `shell.chooseOrg` | Choose one from the switcher at the top of the sidebar. |
| `shell.claimBy` | Claim by |
| `shell.claimedBy` | by {org}, {day} |
| `shell.claimHint` | Empty: any time. |
| `shell.codeClaimed` | Claimed |
| `shell.codeExpired` | Expired |
| `shell.codeMade` | · made {time} |
| `shell.codeRevoked` | Taken back |
| `shell.codesCount` | one: {count} code, the newest first / other: {count} codes, the newest first |
| `shell.codeShortTitle` | Only the start of what's kept: it can't be claimed with this |
| `shell.codeWaiting` | Waiting |
| `shell.consoleAbout` | Every org on this app: what each last reported, where its rows live, and what you can do about it. Nothing here reads an org's content. |
| `shell.consoleShows` | What the console shows |
| `shell.consoleTitle` | Console |
| `shell.contentHash` | Content hash |
| `shell.contentHashHint` | Of everything in this version, so nothing changed since passes for it. |
| `shell.continueAs` | Continue as {role} |
| `shell.continueToBank` | Continue |
| `shell.copyCode` | Copy the code |
| `shell.copyHash` | Copy the hash |
| `shell.copyLink` | Copy the link |
| `shell.copyOrgId` | Copy the org's id |
| `shell.createNamed` | Create “{name}” |
| `shell.createOrg` | Create organization |
| `shell.credits` | Credits |
| `shell.decline` | Decline |
| `shell.declineOrgInvite` | Decline {name}'s invitation |
| `shell.defaultPlugin` | New orgs start with |
| `shell.defaultPluginHint` | One of the approved plugins. |
| `shell.deleteAbout` | Everything in it goes: its people's memberships, spaces, conversations, agents, files and usage. Its people are signed out of it at once. Export its rows first if you may need them. |
| `shell.deleteForGood` | Delete for good |
| `shell.deleteMore` | Delete for good… |
| `shell.deleteTitle` | Delete {name} for good? |
| `shell.earnedDue` | To be paid |
| `shell.earnedHeld` | Held |
| `shell.earnedPaid` | Paid |
| `shell.endAbout` | It brings nobody new from now: whoever follows it signs up as if there were no link. The orgs it brought stay this partner's, with the same share. |
| `shell.endLink` | End the link |
| `shell.endTitle` | End {title}'s link? |
| `shell.enterAsStaff` | Enter as staff |
| `shell.enteringAsStaff` | Entering as staff |
| `shell.exportFirst` | Export its rows (SQL) first |
| `shell.exportRows` | Export its rows (SQL) |
| `shell.filterAll` | All |
| `shell.filterTeams` | Teams |
| `shell.footAll` | one: {count} organization · the most recently active first / other: {count} organizations · the most recently active first |
| `shell.footSome` | {shown} of {total} organizations · the most recently active first |
| `shell.forStaff` | For platform staff |
| `shell.forStaffAbout` | The console lists every organization, for the people who run this app. |
| `shell.giftCodes` | Gift codes |
| `shell.giftCodesAbout` | Credits waiting to be claimed. Someone who runs an org types one in under Billing, and its credits are that org's. |
| `shell.goHome` | Go home |
| `shell.goingInto` | Going into {name} |
| `shell.goIntoAsStaff` | Go into {name} as staff: what you do there is on its record |
| `shell.havePaid` | Have paid |
| `shell.heldAndPaid` | {held} held · {paid} paid so far |
| `shell.heldBack` | {section} is for this org's owners and admins. Ask one of them if you need something changed there. |
| `shell.hereAsStaff` | You're here as staff |
| `shell.howPaid` | How you're paid |
| `shell.inAsStaff` | You're in {name} as staff. What you do here is on its record. |
| `shell.inAsStaffTitle` | You're in {name} as platform staff: what you do is on its record |
| `shell.inItAsStaff` | You're in it as staff |
| `shell.invitations` | Invitations |
| `shell.invitationsCount` | {count} invitations |
| `shell.invitedAs` | You're invited, as {role} |
| `shell.invitedAsAt` | You're invited, as {role} · {time} |
| `shell.invitedFromAs` | {from} invited you, as {role} |
| `shell.invitedFromAsAt` | {from} invited you, as {role} · {time} |
| `shell.isDeleted` | {name} is deleted. |
| `shell.isSuspended` | {name} is suspended. |
| `shell.join` | Join |
| `shell.joinNamed` | Join {name} |
| `shell.justYou` | Just you |
| `shell.keepFirst` | Kept first |
| `shell.keepHint` | Of each payment, before the share. Empty: nothing. |
| `shell.keptIt` | Done, I've kept it |
| `shell.keysAcceptOrgInvite` | invitation accept organization |
| `shell.keysConsole` | staff console platform suspend |
| `shell.keysNewOrg` | create team organization org |
| `shell.keysOrgInvite` | invitation organization |
| `shell.keysOrgSettings` | members usage invite roles organization |
| `shell.keysSwitch` | organization org switch |
| `shell.lapseHint` | Empty: they don't lapse. |
| `shell.lapseOn` | Credits lapse on |
| `shell.lastActive` | Last active |
| `shell.lift` | Lift the suspension |
| `shell.liftAbout` | Its people can go in again, as before. Nothing in it changed while it was suspended. |
| `shell.liftMore` | Lift the suspension… |
| `shell.liftTitle` | Lift the suspension of {name}? |
| `shell.linkName` | Link |
| `shell.linkNameHint` | Letters, digits and hyphens. It can't be changed later. |
| `shell.makeCode` | Make a {amount} code |
| `shell.makePartner` | Make the partner |
| `shell.makeTheCode` | Make the code |
| `shell.moreOf` | {name}: more |
| `shell.moveAbout` | For big orgs: gives it a schema of its own, so its load and its rows stand apart from the shared pool. |
| `shell.movedOrg` | You're no longer in the org you were in. You're in {name}. |
| `shell.moveMore` | Move to another schema… |
| `shell.moveRows` | Move its rows |
| `shell.moveText` | It's closed for a moment, its rows are copied to the new schema as they are, and it opens there on its next use. Its people may see it reconnect. |
| `shell.moveTitle` | Move {name} |
| `shell.name` | Name |
| `shell.nameIt` | Name it |
| `shell.neverPaid` | It never went |
| `shell.newGiftCode` | New gift code |
| `shell.newOrg` | New organization |
| `shell.newOrgAbout` | For a team: you'll own it, and invite people by email. |
| `shell.newOrgMore` | New organization… |
| `shell.newOrgNameHint` | Usually your team's or company's name. You can change it later. |
| `shell.newOrgPlaceholder` | e.g. Acme |
| `shell.newPartner` | New partner |
| `shell.newSchema` | New schema |
| `shell.noCodes` | No gift codes yet |
| `shell.noCodesAbout` | A gift code gives whoever claims it credits for their org. |
| `shell.noMatch` | No organization matches |
| `shell.noneApproved` | No plugins approved |
| `shell.noneApprovedYet` | No plugins approved for you yet. |
| `shell.noPartners` | No partners yet |
| `shell.noPartnersAbout` | A partner is an org with a link. Whoever signs up from it is counted as theirs. |
| `shell.noPayee` | No bank account yet |
| `shell.noPricesApproved` | No prices approved |
| `shell.notePlaceholder` | Conference, November |
| `shell.nothingDue` | Nothing to approve |
| `shell.nothingMatches` | Nothing matches “{search}” |
| `shell.nothingToSet` | Nothing to set here |
| `shell.nothingToSetAbout` | This app adds no sections to an organization's page. |
| `shell.nothingYet` | Nothing in this list yet. |
| `shell.notInOrg` | You're not in an organization |
| `shell.notShownAgain` | This won't be shown again |
| `shell.notShownAgainAbout` | Only a fingerprint of it is kept, so nobody can look it up later. Copy it now. If it's lost, take this one back and make another. |
| `shell.notYet` | Not yet |
| `shell.noVersions` | No versions approved yet |
| `shell.noVersionsAbout` | A plugin's prices count only once its exact version is approved here. |
| `shell.nowIn` | Now in |
| `shell.nowLivesIn` | {name} now lives in “{schema}”. |
| `shell.oneOrg` | One organization here |
| `shell.oneOrgAbout` | This app serves a single organization, so there's nothing to set here. |
| `shell.openAgain` | {name} is open again. |
| `shell.orgAboutGuest` | What {name} is. As a guest, you work in the spaces you're invited to. |
| `shell.orgAboutMember` | What {name} is, and who's in it. |
| `shell.orgAboutPersonal` | Your own organization: just you, and what you make alone. |
| `shell.orgAboutRuns` | Who's in {name}, what it uses, and what it's called. |
| `shell.orgAboutStaff` | You're here as platform staff: what you do is on {name}'s record. |
| `shell.organization` | Organization |
| `shell.organizations` | Organizations |
| `shell.orgsBrought` | one: {count} org brought / other: {count} orgs brought |
| `shell.orgSection` | {name}: {section} |
| `shell.orgSettings` | Organization settings |
| `shell.orgSettingsOf` | {name}'s settings |
| `shell.partner` | Partner |
| `shell.partnerEnded` | Link ended |
| `shell.partnerOrg` | The partner's org |
| `shell.partnerOrgHint` | Its owners and admins are the partner. |
| `shell.partners` | Partners |
| `shell.partnersAbout` | Orgs that bring people here by a link of their own. An org made from a partner's link starts with that partner's plugin, and stays that partner's. |
| `shell.partnersCount` | one: {count} partner, the newest first / other: {count} partners, the newest first |
| `shell.partnerSince` | · since {time} |
| `shell.partnerTitle` | Shown as |
| `shell.partnerTitleHint` | What people who come from the link see it called. |
| `shell.partnerWorks` | Link works |
| `shell.payeeBankHint` | Your bank details come next, on the payment provider's page. |
| `shell.payeeCompany` | A company |
| `shell.payeeCountry` | Country of your bank account |
| `shell.payeeCountryHint` | Its two letters, like US or BR. |
| `shell.payeeKind` | Who's paid |
| `shell.payeeNone` | Say where to send your earnings. You type your bank details on the payment provider's page, and they're never kept here. |
| `shell.payeePerson` | A person |
| `shell.payeeReady` | Your bank account is set up. |
| `shell.payeeWaits` | Your bank details aren't finished yet, or are still being checked. |
| `shell.payingOrgs` | one: {count} customer has paid / other: {count} customers have paid |
| `shell.payoutApproved` | Approved |
| `shell.payoutFailed` | Failed |
| `shell.payoutPaid` | Paid |
| `shell.payoutRef` | Reference |
| `shell.payoutRefHint` | What the bank calls it, if you have it. |
| `shell.payoutReturned` | Sent back |
| `shell.payouts` | Payouts |
| `shell.payoutsAbout` | What partners' customers paid up to {days} days before the month began, less refunds and what was already paid. |
| `shell.payoutSending` | On its way |
| `shell.payoutsLeast` | Less than {amount} waits for the next month. |
| `shell.payoutsMade` | Payouts so far |
| `shell.payoutsOf` | To pay in {month} |
| `shell.payoutsOff` | This app doesn't pay partners |
| `shell.payoutsOffAbout` | Partners' shares aren't added up or paid until the app sets it up. |
| `shell.payoutsPage` | What partners earned, and paying it. Nothing goes out until you approve the amounts. |
| `shell.payoutsSandbox` | This is test money: nobody is really paid. |
| `shell.payoutsTotal` | Total |
| `shell.payTotal` | Pay {amount} |
| `shell.people` | People |
| `shell.percentHint` | Of each payment its orgs make. |
| `shell.percentOf` | Share |
| `shell.personal` | Personal |
| `shell.personalOrg` | Personal org |
| `shell.placement` | Placement |
| `shell.pluginName` | Plugin |
| `shell.plugins` | Plugins |
| `shell.pluginsAbout` | The plugin versions that may set prices. Each approval is for one version exactly as it was read: anything changed in it needs another. |
| `shell.pricesApproved` | Prices approved: {versions} |
| `shell.refresh` | Refresh |
| `shell.rename` | Rename |
| `shell.renamedTo` | Renamed to “{name}”. |
| `shell.renameMore` | Rename… |
| `shell.renameOrg` | Rename organization |
| `shell.renameOrgAbout` | Its people see the new name at once, everywhere. |
| `shell.reopenAbout` | Whoever follows it from now is counted as this partner's again. |
| `shell.reopenLink` | Open it again |
| `shell.reopenTitle` | Open {title}'s link again? |
| `shell.sameSchema` | That's where it is now. |
| `shell.saveChanges` | Save |
| `shell.sayDollars` | Say how many dollars of credits. |
| `shell.sayKeep` | Say how many dollars are kept first. |
| `shell.sayPartnerName` | Name the link. |
| `shell.sayPartnerOrg` | Choose the partner's organization. |
| `shell.sayPartnerTitle` | Say what it's shown as. |
| `shell.sayPercent` | Say its share, from 0 to 100. |
| `shell.schemaRule` | Lowercase letters, digits and _, starting with a letter. |
| `shell.searchOrgs` | Search organizations |
| `shell.searchPlaceholder` | Search by name, id, schema or maker |
| `shell.settleAbout` | Look at the bank or the payment provider first. If it never went, it's owed again and goes with next month's. |
| `shell.settlePayout` | Say what happened |
| `shell.settleTitle` | What happened to this payout? |
| `shell.setUpPayee` | Set it up |
| `shell.share` | {percent} of what its orgs pay |
| `shell.shareKeeping` | {percent} of what its orgs pay, after the first {keep} of each payment |
| `shell.signedInAs` | Signed in as {who} |
| `shell.signedUp` | Signed up |
| `shell.spaces` | Spaces |
| `shell.staff` | Staff |
| `shell.staffAccess` | Staff access |
| `shell.staffLine` | You're in this org as platform staff: what you do is on its record. |
| `shell.startsWith` | Starts with {plugin} |
| `shell.startsWithDefault` | Starts with the app's own |
| `shell.status` | Status |
| `shell.suspend` | Suspend |
| `shell.suspendAbout` | Nobody but staff goes in until you lift it: its people see that it's suspended. Nothing in it is changed or deleted. |
| `shell.suspended` | Suspended |
| `shell.suspendedTitle` | {name} is suspended: nobody goes in for now |
| `shell.suspendMore` | Suspend… |
| `shell.suspendTitle` | Suspend {name}? |
| `shell.switchingTo` | Switching to |
| `shell.switchOrg` | {name}: switch organization |
| `shell.switchOrgWaiting` | one: {name}: switch organization ({count} invitation) / other: {name}: switch organization ({count} invitations) |
| `shell.switchTo` | Switch to {name} |
| `shell.takeBack` | Take back |
| `shell.takeBackAbout` | Nobody can claim it after this, and that can't be undone. If someone still needs it, make them a new one. |
| `shell.takeBackTitle` | Take back this {amount} code? |
| `shell.takeItBack` | Take it back |
| `shell.team` | Team |
| `shell.teamOrg` | Team org |
| `shell.teamOrgs` | Team orgs |
| `shell.termsLapse` | Credits lapse {lapse} |
| `shell.termsLapseClaim` | Credits lapse {lapse} · claim by {until} |
| `shell.termsNoLapse` | Credits don't lapse |
| `shell.termsNoLapseClaim` | Credits don't lapse · claim by {until} |
| `shell.toApprove` | To approve |
| `shell.tryAgain` | Try again |
| `shell.typeToConfirm` | Type {name} to confirm |
| `shell.unsupported` | This app doesn't do that yet. ({reason}) |
| `shell.version` | Version |
| `shell.versionApproved` | Approved |
| `shell.versionsCount` | one: {count} version, the newest first / other: {count} versions, the newest first |
| `shell.versionWithdrawn` | Taken back |
| `shell.waitsNext` | Nothing this month |
| `shell.wasPaid` | It was paid |
| `shell.whatFor` | What it's for |
| `shell.whatForHint` | Whoever claims it sees this in their history. |
| `shell.whichOrgs` | Which organizations |
| `shell.withdrawAbout` | From now this version isn't approved for any organization that asks. It can be approved again later. |
| `shell.withdrawApproval` | Take back |
| `shell.withdrawnBy` | Taken back by {who} {time} |
| `shell.withdrawTitle` | Take back the approval of {plugin} {version}? |
| `shell.yourCode` | Your {amount} gift code |
| `shell.yourCustomers` | Your customers |
| `shell.yourDefaultHint` | What a new customer's organization opens with. |
| `shell.yourEarnings` | Your earnings |
| `shell.yourEarningsAbout` | What a customer pays is held for {days} days, in case it's refunded. What's due is paid once a month. |
| `shell.youreHere` | You're here |
| `shell.youreIn` | You're in {name} |
| `shell.yourLink` | Your link |
| `shell.yourLinkAbout` | Whoever signs up from it is counted as your customer. |
| `shell.yourOrgs` | Your organizations |
| `shell.yourOwn` | Your own |
| `shell.yourOwnOrg` | Your own org |
| `shell.yourPlugins` | Your plugins |
