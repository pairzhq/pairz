---
title: "The API in brief"
description: "Every export of every entry point, a line each. Read it first; pairz docs <name> prints one export whole."
section: "Reference"
order: 0
---

<!-- Made by scripts/digest.ts from the code: run it again rather than edit this page. -->

# The API in brief

Every export of every entry point, read from the code: a function with its parameters (an
object's keys, `?` when optional), a constant with its type, and the types by name; then, as
room allows, the first words of its doc. `pairz docs <name>` prints an export's whole signature
and doc, and where the docs explain it. The [reference](reference.md) and the guides say how
the pieces fit together.

## `pairz`

- `BUCKETS: number[]`
- `CONTACT_READ: 2048`
- `FRONTS: readonly string[]`
- `FRONT_PERSON: RegExp`
- `LISTENER: number`
- `MAINTENANCE_SQL: "maintenance.sql"`
- `PERSON: "x-pairz-person"`
- `SCALE`
- `TIMERS: "sys.timers"`
- `UNIT_ID: RegExp`
- `UNVOUCHED: "unvouched"`
- `allows(allow, actor, input)`
- `atPath(prefix)`
- `behalfOf(actor)`
- `bodyOf(request, most)`
- `byCollection(rules)`
- `byCookie(name, at?)`
- `byHost(find)`
- `callerFrom(request, caller, exempt?)`
- `callerOf({ resources })`
- `callerProblem(caller)`
- `carryFrom(to, from)`
- `checkBlobId(id)`
- `clientAddress(request)`
- `connect(url, options?)`
- `contacts(actor)`
- `contactsPool(most?)`
- `cookieSafe(value)`
- `countedOf(address)`
- `createExecutor({ features, transport, id?, capacity?, key?, metrics?, fetch?, testMode? })`
- `createMetrics({ resource?, exporters?, interval? }?)`
- `createOwner({ store, features, transports, key?, blobs?, blobThreshold?, cache?, metrics?, … })`
- `createRuntime({ store, features, executors?, transports?, key?, blobs?, blobThreshold?, cache?, … })`
- `defineAction(def)`
- `defineCollection(def)`
- `defineEvent(def)`
- `defineFeature(feature)`
- `defineProcessor(def)`
- `exemptProblem(exempt)`
- `failure(code, message, options?)`
- `findUnit(request, ways)`
- `forbidden(message)`
- `forwarded(request)`
- `fromHere(request)`
- `grant(name)`
- `hasFront(request)`
- `hostMatches(pattern, host)`
- `inPerson(actor)`
- `inScope(actor, what, name)`
- `invalid(message)`
- `isPublic(error)`
- `jsonOf(request, most?)`
- `keyOf(secret, use)`
- `linksOf(resources)`
- `loopback(hostname)`
- `loopbackAddress(address)`
- `manualClock(start?)`
- `nearby(hostname)`
- `networksOf(counted)`
- `noMetrics: Metrics`
- `onBehalf(actor)`
- `ownHost(hosts, host)`
- `people(actor)`
- `peopleOrContacts(actor)`
- `personOf(actor)`
- `principalOf(actor)`
- `privateAddress(text)`
- `publicCallers(actor)`
- `redacted(sql)`
- `runtimes(open, { idleMs?, unitOf? }?)`
- `scaleOf(tag)`
- `secretsOf(links)`
- `setClientAddress(request, address)`
- `setUnit(request, unit)`
- `signLink(links, path, params?, ms?)`
- `systemClock: Clock`
- `throughFront({ kind, id })`
- `toUnit(request, unitOf, send)`
- `validator(schema, label)`
- `verifyLink(links, path, query)`
- `vouch(request, { secret, person?, unit?, ttl?, address? })`
- `vouched(request, secret)`
- `whereOf(actor)`
- Types: Accumulator, ActionDef, Actor, Adapters, AllowContext, AppDocuments, AppName, AppNames, Attributes, BlobRef, Blobs, BrowserLimits, Bytes, Caller, CallerSettings, Client, ClientCollection, ClientLink, ClientOptions, Clock, Collection, CollectionDef, CollectionPatch, ContactsPool, Context, CookieSettings, Cookies, Counter, Cursor, DeleteResult, Description, Doc, DocumentOf, Edge, Event, EventDef, Executed, Executor, Exporter, Expr, FailureOptions, Feature, Features, Feed, Filter, FindOptions, Gauge, Graph, Guard, Histogram, HostsSettings, Infer, Inspected, JSONSchema, Json, Known, Labels, LinksSettings, LocalQuery, Lost, Maintenance, Merged, Metric, Metrics, Network, NoFields, Observation, ObserveOptions, Observed, Output, Owner, Pipeline, Point, ProcessorDef, Projection, QueryDef, QueryFn, Read, ReadCollection, ReadContext, RemoteOptions, Render, RenderOptions, Resources, Route, RouteContext, RouteSocket, Row, Runtime, Runtimes, ScheduleDef, ScheduleOptions, SchedulePatch, Scheduled, Scope, Snapshot, Stage, Stats, Store, Timer, TransactionScope, Transport, Unacknowledged, Unit, UnitOf, UpdateResult, ViewCollection, ViewContext, ViewDef, ViewName, Viewer, Views, Watcher, When, Who, WhoContext, WithId, WorkerJob, WorkerKind, Workers, WriteKind, WriteOptions, Written.

## `pairz/gen`


## `pairz/stores/memory`

- `memoryStore()`

## `pairz/stores/sqlite`

- `sqliteStore({ path, cacheKiB?, mmapMiB?, open?, maintenance? })`
- Types: SQLInputValue, SqliteDatabase, SqliteStatement.

## `pairz/stores/durable`

- `durableDatabase(storage)`
- `durableStore(storage)`
- Types: DurableSql.

## `pairz/stores/postgres`

- `copyTenant({ from, to, tenant })`
- `dropTenant(options)`
- `exportTenant(options)`
- `lease(pool, options)`
- `postgresPool({ url, writes?, reads? })`
- `postgresStore({ url?, pool?, schema?, tenant?, trace?, maintenance? })`
- Types: Lease, LeaseOptions, Location, PostgresPool.

## `pairz/stores/latency`

- `withLatency(store, ms)`

## `pairz/blobs/files`

- `fileBlobs({ dir })`

## `pairz/blobs/http`

- `httpBlobs({ url, fetch?, headers? })`

## `pairz/blobs/gcs`

- `gcsBlobs({ bucket, prefix?, timeout?, fetch?, token? })`

## `pairz/blobs/r2`

- `r2Blobs(bucket, { prefix? }?)`
- Types: R2Bucket.

## `pairz/google`

- `CERTS`
- `CLOUD_PLATFORM`
- `IAM_CREDENTIALS`
- `METADATA`
- `OAUTH_TOKEN`
- `googleToken(options?)`
- `signJwt(header, claims, pem)`
- `verifyIdentityToken(jwt, audience, options?)`
- Types: ComputeEngine, GoogleAuthOptions, VerifyOptions.

## `pairz/web`

- `AppBar({ brand?, href?, items?, active?, layout?, end?, label?, className? })`
- `AudioPlayer({ src?, duration?, peaks?, label?, variant?, bars?, className?, children? })`
- `Autocomplete({ id, target, open, label, title?, options, active, empty?, … })`
- `Avatar({ name, kind?, size?, icon?, picture?, initial?, tint?, title?, … })`
- `Badge({ tone?, variant?, …ComponentProps<"span"> })`
- `Barcode({ value, width, height, caption, quiet, set, className })`
- `Button(props)`
- `Calendar({ month, months?, value?, min?, max?, today?, weekStart?, monthFormat?, … })`
- `Card({ as?, padding?, interactive?, title?, icon?, action?, level?, className?, … })`
- `Checkbox({ label?, className?, …Omit<…> })`
- `Chip({ variant?, size?, icon?, as?, href?, onClick?, className?, title?, … })`
- `CodeBlock({ code, title?, actions?, footer?, lines?, from?, height?, follow?, … })`
- `ConfirmDialog(props)`
- `CopyButton({ text, label? })`
- `DEFAULT_THEME: Theme`
- `DataTable(props)`
- `DatePicker({ …Common, value?, onChange })`
- `DateRangePicker({ …Common, value?, presets?, separator?, time?, seconds?, onChange })`
- `DateTimePicker({ value?, today?, timeZone?, format?, min?, max?, minuteStep?, seconds?, … })`
- `DetailList({ item?, fields?, layout?, bare?, depth?, className? })`
- `DetailValue({ value, field?, as?, depth? })`
- `Dialog({ open, title?, description?, label?, size?, placement?, focus?, bare?, … })`
- `Divider({ className, ...rest })`
- `Drawer({ open, side?, title?, label?, className?, children?, onClose })`
- `EXPORT_FORMATS`
- `EmptyState({ icon?, tone?, title, heading?, id?, action?, className?, children? })`
- `Field({ label, hint?, hintAlign?, error?, required?, htmlFor?, layout?, labelWidth?, … })`
- `FileInput({ id?, name?, accept?, multiple?, required?, disabled?, placeholder?, label?, … })`
- `Form({ gap?, className?, children?, id?, aria-label?, aria-labelledby?, onSubmit?, …FormAttributes })`
- `Grid({ as?, columns?, min?, gap?, align?, collapse?, className?, children?, … })`
- `GridItem({ span?, as?, className?, children?, …Omit<…> })`
- `Heading({ level?, size?, align?, className?, children?, …Omit<…> })`
- `ICONS: IconName[]`: Values: activity, alert, archive, attach, ban, bell, bot, branch, building, chart, cart, chat, chat-round, check, check-circle, chevron, chevron-down, chevron-left, close, compose, computer, credit-card, copy, down, download, enter, external, eye, eye-off, file, folder, gift, globe, hash, home, image, info, invite, lock, mail, menu, mic, mic-off, more, move, note, panel, pause, pencil, person, play, piggy-bank, plus, refresh, restore, retry, search, selector, send, server, settings, share, shield, sidebar, signout, sparkles, stop, star, trash, tags, terminal, tool, users, waveform.
- `Icon({ …Source, size?, filled?, label?, className? })`
- `IconButton(props)`
- `InlineEdit({ value, label, maxLength?, size?, className?, save, done })`
- `Input({ icon?, end?, addon?, addonEnd?, size?, invalid?, className?, …Omit<…> })`
- `Kbd({ children, className? })`
- `LazyView({ kind, item?, hints?, fallback? })`
- `ListGroup({ items, flush?, label?, className?, …Omit<…> })`
- `LiveClock({ format?, timeZone?, label?, className? })`
- `Logo({ variant?, size?, name?, className? })`
- `LongText({ text, lines?, className? })`
- `Markdown({ text, streaming?, className? })`
- `Menu({ label, icon?, text?, items, align?, side?, variant?, size?, … })`
- `MultiPicker({ …Common<T>, values, none?, onChange })`
- `NavItem({ href?, onClick?, icon?, leading?, end?, description?, current?, quiet?, … })`
- `NoPrint({ as?, className?, children? })`
- `Notice({ tone?, title?, icon?, action?, role?, className?, children? })`
- `PAGE_SIZES: number[]`
- `PAIRZ_ABOUT: SignInAbout`
- `Page({ title, heading?, id?, description?, icon?, leading?, back?, badges?, … })`
- `Pagination({ total, state, sizes?, showSinglePageSize?, className?, onState })`
- `Palette({ sources, hints, own?, placeholder? })`
- `Part({ part })`
- `Picker({ …Common<T>, value, placeholder?, onChange })`
- `Popover({ label, side?, align?, width?, className?, children, trigger })`
- `PrintOnly({ as?, className?, children? })`
- `ProductBarcode({ …BarcodeProps, …BarcodeOptions })`
- `Radio({ label?, className?, …Omit<…> })`
- `RailItem(props)`
- `RecordDialog(props)`
- `ResizeHandle({ label, value, min, max, edge?, className?, onChange, onReset? })`
- `RowsEditor({ rows, min?, max?, label?, addLabel?, add?, removeIcon?, removeLabel?, … })`
- `SIGN_IN_WORDS`
- `STANDARD_PRESETS: Preset[]`: Values: today, yesterday, last7Days, last30Days, thisMonth, lastMonth, thisYear, lastYear, allTime.
- `Screen({ footer?, className?, children?, …Omit<…> })`
- `Select({ size?, addon?, addonEnd?, placeholder?, className?, …Omit<…> })`
- `Skeleton({ as?, height?, width?, radius?, className? })`
- `Spacer({ className, ...rest })`
- `Spinner({ variant?, size?, label?, className? })`
- `Split({ aside, side?, width?, sticky?, stacked?, label?, className?, children?, … })`
- `Stack({ as?, direction?, gap?, align?, justify?, wrap?, className?, children?, … })`
- `Switch({ checked, on?, off?, label?, size?, joined?, className?, onChange, … })`
- `TableExportFormats`
- `Tabs({ label, value, tabs, variant?, justified?, panel?, className?, onChange })`
- `TagsInput({ values, label?, id?, name?, placeholder?, disabled?, className?, onChange })`
- `Terminal({ session, label?, historyKey?, autoFocus?, className? })`
- `Text({ as?, size?, tone?, weight?, align?, mono?, truncate?, className?, … })`
- `Textarea({ autoGrow?, maxHeight?, bare?, invalid?, className?, …ComponentProps<…> })`
- `TileGrid({ tiles, label?, className? })`
- `Time({ at, long?, className? })`
- `TimeFields({ value, step?, seconds?, label?, onChange, onEnter? })`
- `Title({ text? })`
- `Toasts({ placement? })`
- `Toolbar({ start?, grow?, end?, label?, gap?, className?, children?, …Omit<…> })`
- `Tooltip({ text, side?, describe?, disabled?, children })`
- `TopBar({ start?, center?, end?, className? })`
- `Waveform({ peaks?, bars?, progress?, step?, label?, valueText?, disabled?, live?, … })`
- `addDays(day, count)`
- `addMonths(day, count)`
- `ago(date, now?, long?)`
- `appBase()`
- `barcodeBars(text, width?, options?)`
- `barcodePng(value, options?)`
- `bars(text, width?, { set?, quiet? }?)`
- `bytes(n)`
- `chooseScheme(scheme)`
- `chosenScheme()`
- `clampDayTime(value, min?, max?)`
- `clock(ms, round?)`
- `closePalette()`
- `code128(text, { set? }?)`
- `code39(value, { check? }?)`
- `dateOfDayTime(value, timeZone?)`
- `dayTimePattern(locale?, seconds?)`
- `defineWords(area, phrases)`
- `deviceName(agent?)`
- `dismissToast(id)`
- `display(mode)`
- `documentPdf(pages, options?)`
- `download(format, { headers, rows }, name, options?)`
- `downloadTableFile(format, sheet, name, options?)`
- `drawDocumentPdf(pages, options?)`
- `ean13(value)`
- `ean8(value)`
- `eanDigits(value, length)`
- `exportFile(format, { headers, rows }, name, options?)`
- `exportTableFile(format, sheet, name, options?)`
- `fill(text, blanks)`
- `formatDate(date, options?)`
- `formatDateTime(date, options?)`
- `formatDay(day, format?)`
- `formatDayTime(value, format?, seconds?)`
- `formatList(items, type?)`
- `formatNumber(n, options?)`
- `formatPattern(at, pattern, locale?)`
- `formatTime(date, options?)`
- `go(path, { replace? }?)`
- `humanize(field)`
- `iconOf(icon, size)`
- `isDay(value)`
- `isDayTime(value)`
- `keep(key, value)`
- `kept(key)`
- `knownWords()`
- `lang()`
- `message(error)`
- `node(value)`
- `nowIn(timeZone?, step?, now?, seconds?)`
- `openLink(url)`
- `openPalette(step?)`
- `optionId(list, index)`
- `parseDay(text, format?)`
- `parseDayTime(text, pattern?, locale?)`
- `parsePattern(text, pattern, locale?)`
- `partsOfDayTime(value)`
- `patternProblem(pattern, locale?)`
- `pdfImage(source)`
- `presetRange(preset, today, { fiscalYearStart?, min? }?)`
- `pushState()`
- `rangePresets(today, { keys?, fiscalYearStart?, min?, max? }?)`
- `refusedField(error)`
- `remind(text)`
- `reportLooking(call, doc?)`
- `resample(levels, count)`
- `safeHref(url)`
- `sayText(text)`
- `setWords(words)`
- `shortcutLabel(text, mac?)`
- `signInPageOf(features)`
- `signOut()`
- `surface()`
- `tableAddress(where, pageSize)`
- `tablePdf(sheet, options?)`
- `tableQuery(where, state?, extra?)`
- `tableSheet(columns, rows, footerRows?, values?)`
- `tableState(where, pageSize)`
- `tableView(rows, columns, state, { paged?, locale? }?)`
- `tell(text)`
- `textWidth(text, size?, font?)`
- `toCsv({ headers, rows }, { formulas }?)`
- `toExcel({ headers, rows }, name, { formulas }?)`
- `toJson({ headers, rows }, { json }?)`
- `toPdf(sheet, options?)`
- `toSql({ headers, rows }, table)`
- `toXlsx({ headers, rows }, name)`
- `toXml({ headers, rows })`
- `toast(message, how?)`
- `todayIn(timeZone?, now?)`
- `turnPushOff(call)`
- `turnPushOn(key, call)`
- `useConfirm()`
- `useFormState()`
- `useFormSubmit(handler)`
- `useRefresh(ms)`
- `useShortcuts(shortcuts, { enabled?, within? }?)`
- `web(options)`
- `wordsOf(features)`
- `wrapText(text, width, size?, font?)`
- Types: Align, AppBarItem, AppBarProps, AutocompleteOption, AutocompleteProps, AvatarProps, BadgeProps, BarcodeOptions, Binding, Blanks, ButtonProps, CalendarValue, CardProps, CheckboxProps, ChipProps, Clock, CodePart, CodeTone, Column, ConfirmDialogProps, ConfirmOptions, Control, DataTableProps, DatePickerProps, DateRange, DateRangePickerProps, DateTimePickerProps, DayFormat, DayTime, DayTimeFormat, Detail, DetailListProps, DialogProps, DisplayMode, DrawerProps, Drawing, Drawn, EmptyStateProps, ExportCell, ExportChoice, ExportFormat, ExportOptions, FieldProps, FileInputProps, FormProps, GridItemProps, GridProps, HeadingProps, IconButtonProps, IconLike, IconName, IconProps, InputProps, Justify, ListGroupItem, ListGroupProps, LiveClockProps, LongTextProps, MenuItem, MenuProps, MenuTrigger, MultiPickerProps, NoticeProps, PageProps, PageSize, PaginationProps, PaletteControl, PaletteDialog, PaletteGroup, PaletteItem, PaletteStep, PartAnswer, PartSubmit, PdfFont, PdfImage, PdfOptions, Phrase, PickerOption, PickerProps, Picture, PopoverProps, PopoverTrigger, Preset, PushState, RadioProps, RailItemProps, RangePreset, RecordChange, RecordDialogProps, RecordForm, RecordUpdate, RowKey, RowsEditorProps, Say, Scheme, ScreenProps, SelectProps, Sheet, SignInAbout, SignInPage, SignInPoint, SignInWords, SkeletonProps, Space, SpinnerProps, SplitProps, StackProps, SwitchProps, Tab, TableExportFormat, TableExportOptions, TableExportSheet, TablePdfOptions, TableState, TableToolbarLayout, TableToolbarPart, TabsProps, TagsInputProps, TerminalOutput, TerminalSession, TextProps, TextTone, TextareaProps, Theme, Tile, TileGridProps, TimeFieldsProps, TimeProps, ToastOptions, ToastPlacement, ToastTone, ToastsProps, Tone, ToolbarProps, TooltipProps, TopBarProps, WebOptions, Where, Who, Widgets, Words.
- From `pairz`: `Client`, `ClientLink`, `Known`, `connect`.

## `pairz/web/words`

- From `pairz/web`: `Blanks`, `Phrase`, `Say`, `Words`, `defineWords`, `fill`, `formatDate`, `formatDateTime`, `formatList`, `formatNumber`, `formatTime`, `knownWords`, `lang`, `sayText`, `setWords`, `wordsOf`.

## `pairz/web/pt-br`

- `ptBR: Feature` (default)

## `pairz/web/server`

- `routePage(runtime, options)`
- `routePageHtml(resources, options)`
- `webPage: Feature`
- `widgetsOf(options)`
- Types: Asset, Code, PageSettings, RoutePageOptions, SnapshotOptions, WidgetsOptions.
- From `pairz/web`: `Widgets`.

## `pairz/web/widget`

- `metaOf(result)`
- `widget(options)`
- `widgetOf(result)`
- Types: Json, WidgetMeta, WidgetOptions.

## `pairz/web/theme`

- `GOOGLE_FONTS`
- `fontsOf(theme)`
- `fromGoogle(url)`
- `plainColour(value)`
- `preloadsOf(theme)`
- `themeCss(theme)`
- `themeOf(features)`

## `pairz/web/export`

- From `pairz/web`: `BarcodeOptions`, `Drawn`, `EXPORT_FORMATS`, `ExportCell`, `ExportFormat`, `ExportOptions`, `PageSize`, `PdfFont`, `PdfImage`, `PdfOptions`, `Sheet`, `TableExportFormat`, `TableExportOptions`, `TableExportSheet`, `TablePdfOptions`, `barcodeBars`, `barcodePng`, `bars`, `code128`, `code39`, `documentPdf`, `drawDocumentPdf`, `ean13`, `ean8`, `eanDigits`, `exportFile`, `exportTableFile`, `pdfImage`, `tablePdf`, `tableSheet`, `textWidth`, `toCsv`, `toExcel`, `toJson`, `toPdf`, `toSql`, `toXlsx`, `toXml`, `wrapText`.

## `pairz/web/node`

- `bundle(entry, options?)`
- `listen(fetch, options?)`
- `serve(open, options?)`
- `toBun(fetch, { front? }?)`
- `toNode(fetch, { front? }?)`
- Types: App, BunAttached, BundleOptions, Holding, ListenOptions, Listener, NodeAttached, NodeFront, ServeOptions.

## `pairz/workers`

- `alarmClock(storage, busy?)`
- `unitObject(open)`
- `unitWorker({ binding, unitOf })`
- Types: DurableNamespace, DurableState, DurableStorage, UnitApp, UnitObjectClass, UnitOpening.

## `pairz/terminal`

- `Composer({ prompt })`
- `Part({ part })`
- `Scrollback({ entries })`
- `TypingContext`
- `terminal(options)`
- Types: Entry, TerminalOptions.
- Everything in `pairz/features/terminal/contract`.

## `pairz/exporters`

- `exposition({ collect })`
- `otlp({ url, headers?, timeout? })`
- `text(snapshot)`
- From `pairz`: `createMetrics`.

## `pairz/describe`

- `DECLARATION_FORMAT: 1`
- `DEPENDS: "depends on input"`
- `PROBES`
- `admission(allow, actor, input?)`
- `describe(feature, options?)`
- `helperOf(allow)`
- `listing(d)`
- `methodsOf(route)`
- `minimalOf(schema, depth?)`
- `placeOf(name, shell?)`
- `probe(allow, input?)`
- `underName(path, feature)`
- Types: ActionDeclaration, Admission, CallerKind, Callers, CheckDeclaration, CollectionDeclaration, Declaration, DescribeOptions, EntryDeclaration, EventDeclaration, Helper, Listing, NeedDeclaration, Place, Power, ProcessorDeclaration, QueryDeclaration, Readable, ResourceRead, RouteDeclaration, ScheduleDeclaration, SettingDeclaration, SettingField, SharedDeclaration, ToolDeclaration, ViewDeclaration, WorkerDeclaration.

## `pairz/testing`

- `TEST_ACTOR: "x-test-actor"`
- `args()`
- `boundaries({ root, features, folders? })`
- `createWorker(options, callbacks?)`
- `env(name)`
- `fakeComputer(topic, first, { lose?, info?, updates?, workloads? }?)`
- `host(hypervisor)`
- `openTo(actor, features)`
- `runtime: "deno" | "bun" | "node"`
- `serve(handler)`
- `spawn(script, { args?, env? }?)`
- `tempDir()`
- `tempFile(suffix?)`
- `temporary(store)`
- `test(name, fn?)`
- `testClient(url, options?)`
- `testWho: Feature`
- `ticketFor({ fetch }, actor)`
- Types: FakeComputer, Fn, Options, SignInWith, TestActor, TestClient, TestClientOptions, TestView, WorkerWorkHandler.

## `pairz/testing/words`

- `englishLeft(markup, area)`
- `keyed(area, phrases)`
- `pseudoWords(area?)`
- `wordsList(words)`

## Features

`pairz/features/<name>` default-exports the feature, and `/web` and `/terminal` its front ends
where it has them. Each of them exports everything its `/contract` does too, listed with it.
Each feature's page, in [features](reference/features.md), says what it keeps and does.

### `pairz/features/accounts`, `/web`, `/contract`

- `accounts: Feature` (default)
- `accountsWeb: Feature` (`/web`, default)
- `SKEW: number`
- `accountHeaders(provider)`
- `base64url(bytes)`
- `challenge(verifier)`
- `codeWord(code)`
- `digest(text)`
- `expiresOf(answer, now, renewable?)`
- `random(bytes?)`
- `seal(secret, account, tokens)`
- `tokens(fetch, provider, params, signal?)`
- `unseal(secret, account, kept)`
- Types: Account, AccountProvider, AccountSection, AccountsSettings, Changed, Connecting, OAuth, Profile, ProviderShown, Status, TokenAnswer, Tokens.

### `pairz/features/api`, `/web`, `/contract`

- `api: Feature` (default)
- `apiWeb: Feature` (`/web`, default)
- `roleOf(scope)`
- Types: ApiKey, ApiPreset, KeyActor.

### `pairz/features/chat`, `/web`, `/terminal`, `/contract`

- `chat: Feature` (default)
- `chatWeb: Feature` (`/web`, default)
- `chatTerminal: Feature` (`/terminal`, default)
- `ANSWERS`: Values: once, thread, origin, always, deny, here, me.
- `BACK: "back"`
- `CALL_TOOL: "call_tool"`
- `CONTACT_TEXT: 4096`
- `FAILED`
- `FILE_CHARS: 20000`
- `FILE_DATA: 14000000`
- `MEDIA_TYPE: RegExp`
- `MEDIA_TYPE_LENGTH: 127`
- `SAID: Record<Answer, string>`
- `SEARCH_TOOLS: "search_tools"`
- `SEND: "send_message"`
- `SHARE: "share"`
- `agentsNamed(ctx, names)`
- `agentsOf(ctx)`
- `agentsShown(ctx, names)`
- `ask(ctx, a)`
- `defaults(agents)`
- `handDraft(thread, text)`
- `heldTold(m, name?)`
- `inCode(why)`
- `isAnswer(m)`
- `letOrigin(ctx, l)`
- `lineage(db, id, { agent?, limit?, since?, batched? }?)`
- `modelOf({ model, effort, maxTokens, temperature })`
- `notesOf(thread)`
- `originKey(origin)`
- `originOf(actor)`
- `planTools(given, above, notes?, code?)`
- `question(ctx, { to, text })`
- `ranAgain(ctx)`
- `runTool(ctx, name, input, at)`
- `said(answer, asked)`
- `searched(found, input)`
- `sourcedNotes(ctx, { agent, thread })`
- `sourcedTools(ctx, { agent, thread })`
- `textual(type)`
- `toldOf(error)`
- `tool(def)`
- `toolText(ctx, call, viewer)`
- `toolsOf({ resources, actions?, describe? })`
- `unfit(name, tool, input)`
- `unwrapped(input, has)`
- `withdraw(ctx, filter)`
- `workIn(ctx, named, verb?)`
- `workingFor(actor)`
- Types: ActionTool, Addition, AdditionEntry, AdditionShown, Agent, AgentModel, AgentSource, Answer, Approval, Ask, AskView, Asking, ChatSettings, ComposerControl, ComposerNote, ContactSend, ContextEntry, ConversationView, File, FileAbout, Grant, HomeView, Letting, Listed, Live, LiveCall, Message, Moving, MovingPlace, Offer, Origin, Prompt, Ran, RefusalView, Roster, RosterSource, Sending, ShownCall, Step, Team, Thread, ThreadsSettings, Tool, ToolAnnotations, ToolAt, ToolContext, ToolPlan, ToolRun, ToolSource, ToolViews, Turn, WelcomeStep, WorkVerb.

### `pairz/features/chat-channels`

- `chatChannels: Feature` (default)

### `pairz/features/chat-channels-pt-br`

- `chatChannelsPtBr: Feature` (default)

### `pairz/features/computers`, `/web`, `/terminal`, `/contract`

- `computerDownloads(from?)`
- `computers: Feature` (default)
- `startPool(options)`
- `computersWeb: Feature` (`/web`, default)
- `computersTerminal: Feature` (`/terminal`, default)
- `POOL`
- `POOL_KIND: "pool"`
- `RELEASES`
- `WORK`
- `offerUpdate(ctx, kind, id, info?)`
- `releaseOf(version?)`
- `upgradeAsks(ctx, { dryRun?, log?, quiet?, now? }?)`
- Types: ArchiveInput, Computer, ComputerCost, ComputerPrices, ComputerWake, ComputersSettings, CustomHostnames, Desk, DnsTxt, Domain, Downloads, EnvChanged, EnvVar, Failed, HttpRequestHead, HttpResponseHead, Job, JobsStartInput, Pool, PoolAssign, PoolOptions, PoolRelease, Preview, PreviewsSettings, PublishSettings, Scope, TerminalResult, Upgraded, WakeEstimate.

### `pairz/features/contacts`, `/web`, `/contract`

- `contacts: Feature` (default)
- `contactsWeb: Feature` (`/web`, default)
- `CONTACT: "contact:"`
- `contactOf(actor)`
- Types: Contact.

### `pairz/features/dev-sign-in`

- `devSignIn: Feature` (default)

### `pairz/features/email`, `/contract`

- `email: Feature` (default)
- `allowed(settings, from)`
- `captureEmail({ directory? }?)`
- `mime(message, from, { date?, replyTo? }?)`
- `quotedPrintable(text)`
- `typeOf(filename)`
- Types: CapturedMail, EmailAdapter, EmailAttachment, EmailMessage, EmailSettings, SendmailSettings, SmtpSettings.

### `pairz/features/email-sign-in`, `/contract`

- `emailSignIn: Feature` (default)
- `INVITE_FRAGMENT: "email-invite"`
- Types: Code, EmailSignInHost, EmailSignInMessages, EmailSignInSettings, EmailWords, Login, SignedInByEmail.

### `pairz/features/google-sign-in`, `/contract`

- `googleSignIn: Feature` (default)
- `verify(token, keys, audience, now?)`
- Types: Claims, GoogleKeys, GoogleSettings, Jwk.

### `pairz/features/history`, `/contract`

- `history: Feature` (default)
- Types: HistorySettings, Outline, Summary.

### `pairz/features/identity`, `/contract`

- `identity: Feature` (default)
- `SESSION: "session"`
- `hash(secret)`
- `signedIn(cookies, { person?, session? })`
- Types: Credential, Person.

### `pairz/features/maintenance`, `/contract`

- `maintenance: Feature` (default)
- `isMaintenance(actor)`
- `serveMaintenance(request, { runtime })`
- Types: MaintenanceActor, MaintenanceLog, MaintenanceSettings.

### `pairz/features/mcp`, `/contract`

- `mcp: Feature` (default)
- `MCP_LIMITS: McpLimits`
- Types: DeclaredServer, McpLimits, McpSettings, McpTool.

### `pairz/features/mcpClient`, `/contract`, `/web`

- `mcpClient: Feature` (default)
- `mcpClientWeb: Feature` (`/web`, default)
- Types: McpClientSettings, McpConnected, McpInstallMode, McpIntegration, McpIntegrationState, McpNotLoaded, McpPending, McpReconnectReason, McpServerStatus, McpSpacesPolicy, McpStatus, McpTool, McpWaitingOn, PreregisteredClient.

### `pairz/features/memory`, `/web`, `/terminal`, `/contract`

- `memory: Feature` (default)
- `memoryWeb: Feature` (`/web`, default)
- `memoryTerminal: Feature` (`/terminal`, default)
- `keepMemory(ctx, { text, about, core?, by, source?, in? }, id?)`
- `memoryPeopleFor(messages, agents, actor?)`
- `memoryPeopleIn(messages, agents)`
- `memorySettings({ resources })`
- Types: Memory, MemorySettings.

### `pairz/features/memory-extraction`

- `memoryExtraction: Feature` (default)

### `pairz/features/models`, `/contract`

- `models: Feature` (default)
- `EFFORTS: Effort[]`: Values: none, minimal, low, medium, high, xhigh, max.
- `connectedOf(ctx)`
- `fake({ delayMs? }?)`
- `mayUse(ctx, call)`
- `plansInOrder(providers)`
- `used(ctx, use)`
- Types: Caller, Completion, ConnectedPlans, Cost, Effort, Embedding, EmbeddingsAdapter, Endpoint, Generate, Harness, Image, ImageAdapter, ImageAnswer, ImageData, ImageMade, ImageReference, ImageRequest, Images, LlmAdapter, LlmChunk, LlmFile, LlmMessage, LlmRequest, LlmState, LlmTool, Media, ModelCall, ModelKeys, ModelRef, ModelSettings, ModelUse, OfferedModel, OfferedProvider, PlanOn, PlanPays, PlansConnected, Price, Prices, Provider, Resolved, StopReason, ToolCall, Transcript, Usage, UseContext, UseListener.

### `pairz/features/openapi`, `/contract`

- `FILE_TYPES: string[]`: Values: image/png, image/jpeg, image/gif, image/webp, application/pdf, audio/*, video/*, text/plain, text/csv.
- `openapi(options)`
- Types: OpenApi, OpenApiFile, OpenApiHeaders, OpenApiOperation, OpenApiOptions, OpenApiSettings.

### `pairz/features/password-sign-in`, `/contract`

- `passwordSignIn: Feature` (default)
- `SAID`
- `aTry(ctx, asker, counting, now?)`
- `hashPassword(password)`
- `keepPerson(ctx, person, { email?, name?, at? })`
- `noPassword(password)`
- `passwordIn(password)`
- `readable(stored)`
- `same(a, b)`
- `sessionFor(ctx, person)`
- `stale(stored)`
- `step(action, fields, options?)`
- `take(ctx, counting, kind, whose, now)`
- `verifyPassword(password, stored)`
- Types: Asker, Counting, PasswordLogin, PasswordSignInSettings.

### `pairz/features/push`, `/web`, `/contract`

- `push: Feature` (default)
- `pushWeb: Feature` (`/web`, default)
- `vapidKeys()`
- Types: PushDevice, PushNotice, PushSettings.

### `pairz/features/routines`, `/web`, `/contract`

- `routines: Feature` (default)
- `routinesWeb: Feature` (`/web`, default)
- Types: ListedRoutine, Routine, RoutinePanel, RoutineRun, Schedule.

### `pairz/features/skills`, `/web`, `/contract`

- `skills: Feature` (default)
- `skillsWeb: Feature` (`/web`, default)
- `planning: Skill`
- Types: ShownSkill, Skill, SkillDoc, SkillFile.

### `pairz/features/spaces`, `/web`, `/terminal`, `/contract`

- `spaces: Feature` (default)
- `AGENT_ROLES` (`/web`)
- `spacesWeb: Feature` (`/web`, default)
- `spacesTerminal: Feature` (`/terminal`, default)
- `ORG: "*"`
- `ORG_ROLES`: Values: owner, admin, finance, member, guest.
- `PERSONAL: "personal"`
- `PROFILE: "profile"`
- `PUBLIC: "public"`
- `ROLES: Record<string, Verb[]>`
- `audience(ctx, to)`
- `beyond(ctx, to)`
- `idsIn(text)`
- `may(ctx, verb, space, on?)`
- `memberKey({ kind, id, key? })`
- `must(ctx, verb, space, message?)`
- `mustOwnOr(ctx, owner, verb, space, message)`
- `nameOf(id, names?)`
- `namesFor({ resources, db }, ids)`
- `namesIn({ resources, db }, ids)`
- `namesOf(profiles)`
- `orgRoleOf(actor, ctx)`
- `picturesIn({ resources, db }, ids)`
- `present(ctx, space)`
- `reachOf(actor, ctx)`
- `runsOrg(role?)`
- `seesOrgUsage(role?)`
- `sharedWith(ctx, on, id)`
- `withNames(text, names)`
- Types: Beyond, DeclaredSpace, DirectoryPort, Invitation, Member, NamesResource, NamesSource, OrgRole, Profile, Reach, Reached, Request, Shared, Space, SpaceAgents, SpaceInvite, SpaceMembers, SpaceSidebar, SpaceTab, Verb.

### `pairz/features/terminal`, `/contract`

- `terminal: Feature` (default)
- `accent(s)`
- `bold(s)`
- `command(def)`
- `dim(s)`
- `plain(s)`
- `red(s)`
- `short(s, n?)`
- Types: Command, Commands, Notices, Printed, ShellState, Terminal.

### `pairz/features/terminal-shell`

- `terminalShell: Feature` (default)

### `pairz/features/usage`, `/web`, `/terminal`, `/contract`

- `usage: Feature` (default)
- `usageWeb: Feature` (`/web`, default)
- `usageTerminal: Feature` (`/terminal`, default)
- `CATEGORIES: Categories`
- `UNITS: string[]`: Values: input, output, cached, cacheWrite, reasoning, seconds, calls.
- `partsOf(quantities, rate)`
- `priced(quantities, rate)`
- `rate(ctx, use, charges?)`
- `totals(records, { filter?, by?, units? }?, { db?, rollups?, categories? }?)`
- Types: ActivityCall, ActivityItem, ActivityKind, Categories, Parts, PriceRate, Quantities, Rate, Rollups, Totals, UsageName, UsageRecord, UsageSettings, Use.

### `pairz/features/voice`, `/contract`

- `voice: Feature` (default)
- `VOICE_GAP: 12`
- `VOICE_KEEP: 30`
- `VOICE_LIMITS: Limits`
- `VOICE_TEXTS: Record<string, Texts>`
- `twilioSignature(token, url, form?)`
- Types: DeclaredVoiceNumber, VoiceBlock, VoiceCall, VoiceLimits, VoiceNumber, VoiceSettings, VoiceTexts.

### `pairz/features/web-lines`, `/contract`

- `webLines: Feature` (default)
- `WEB_LIMITS: WebLimits`
- Types: DeclaredSite, WebLimits, WebSettings.

### `pairz/features/web-shell`, `/contract`

- `webShell: Feature` (default)
- `ItemBack({ to, onBack })`
- `ItemLink({ item, className?, label?, children })`
- `ItemsOf({ value, children })`
- `ORG_ROLES`
- `onOrgsChanged(listener)`
- `orgRoleName(role)`
- `orgsChanged()`
- `pageItems(path, item)`
- `panelItems(part, item)`
- `restand(call)`
- `runs(standing)`
- `seesOrgUsage(standing)`
- `useItems()`
- `usePanelAsk()`
- `useStanding(call, enabled?)`
- `withQuery(path, change)`
- Types: Items, OrgSection, OrgsShown, OrgsSlot, PaletteSource, Panel, Section, ShellSettings, Standing, UserMenuEntry.

### `pairz/features/webTools`, `/contract`

- `webTools: Feature` (default)
- `allowed(url, resolve)`
- `blocked(address)`
- Types: Resolve, SearchAdapter, SearchRequest, SearchResult, WebToolsContext, WebToolsSettings.

### `pairz/features/whatsapp`, `/web`, `/contract`

- `whatsapp: Feature` (default)
- `whatsappWeb: Feature` (`/web`, default)
- `GAP: 12`
- `WINDOW: 24`
- `buttons(body, choices, { header?, footer? }?)`
- `carousel(body, cards)`
- `clip(text, max)`
- `document(file, filename, caption?)`
- `hookRoute(request, { runtime })`
- `image(picture, caption?)`
- `list(body, button, sections, { header?, footer? }?)`
- `text(body)`
- Types: Card, Choice, DeclaredNumber, Row, Section, TemplateSend, WaMedia, WaPart, WhatsAppCode, WhatsAppNumber, WhatsAppPhone, WhatsAppSettings, WhatsAppTemplate, WhatsAppTemplatesSettings, WhatsAppThread.
