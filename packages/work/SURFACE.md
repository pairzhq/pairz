# SURFACE.md

<!-- Written by pairz gen from the app's own features. Don't edit it: run pairz gen. -->

What the app's own features (`features/<name>/`) let callers do, as they declare it: a fact a line,
the riskiest first. Reviewing a change, read this file's diff first, then the code behind its risky
lines. Callers: person · agent · contact · public · key, each ✓ (let in), ✗ (kept out) or
"depends on input". Pairz's features and installed packages' aren't here.

## `boards`

### Who may do what

- Action `board.create`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `create_board`
- Action `board.delete`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `board.update`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `card.create`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `create_card`
- Action `card.delete`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `card.move`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `move_card`
- Action `card.update`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `update_card`

### Goes past the caller

- `lib/people.ts`: `.as()`, the system, which no rule restricts

### Rules

- guard: one function for every collection (not `byCollection`, so it names none)
- shared `board`: in a space
- shared `card`: in a space

### Data

- `board`: open schema
- `board.archived`: string
- `board.at`: string, required
- `board.by`: string
- `board.columns`: array, required
- `board.description`: string
- `board.in`: string, required
- `board.name`: string, required
- `board.updated`: string
- `board.updatedBy`: string
- `card`: open schema
- `card.assignee`: string
- `card.at`: string, required
- `card.board`: string, required
- `card.by`: string
- `card.column`: string, required
- `card.description`: string
- `card.due`: string
- `card.in`: string, required
- `card.labels`: array
- `card.order`: number, required
- `card.title`: string, required
- `card.updated`: string
- `card.updatedBy`: string

### What reacts

- none

### Routes

- none

### Tools for agents

- `create_board`: calls Action `board.create` · offered where its `offer` decides
- `create_card`: calls Action `card.create` · offered where its `offer` decides
- `list_boards`: its own code · offered where its `offer` decides
- `move_card`: calls Action `card.move` · offered where its `offer` decides
- `read_board`: its own code · offered where its `offer` decides
- `update_card`: calls Action `card.update` · offered where its `offer` decides

### Settings it reads

- `boardsText`

## `documents`

### Who may do what

- Action `document.create`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `document.delete`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `document.presence`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `document.rename`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `document.restore`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action `document.save`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- query `document.list`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- query `document.recent`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- query `documentVersion.history`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓

### Goes past the caller

- none

### Rules

- guard: one function for every collection (not `byCollection`, so it names none)
- shared `document`: in a space
- shared `documentPresence`: `write: "read"`
- shared `documentVersion`: in a space

### Data

- `document`: open schema
- `document.createdAt`: string, required
- `document.createdBy`: string, required
- `document.in`: string, required
- `document.savedAt`: string, required
- `document.savedBy`: string, required
- `document.savedFor`: string
- `document.size`: integer, required
- `document.text`: string, required
- `document.title`: string, required
- `document.version`: integer, required
- `documentPresence`: open schema, in memory only
- `documentPresence.at`: string, required
- `documentPresence.document`: string, required
- `documentPresence.in`: string, required
- `documentPresence.state`: "open" | "editing", required
- `documentPresence.who`: string, required
- `documentVersion`: open schema
- `documentVersion.added`: integer, required
- `documentVersion.at`: string, required
- `documentVersion.base`: integer
- `documentVersion.by`: string, required
- `documentVersion.document`: string, required
- `documentVersion.for`: string
- `documentVersion.from`: integer
- `documentVersion.in`: string, required
- `documentVersion.kind`: "create" | "save" | "rename" | "restore" | "write" | "append" | "edit", required
- `documentVersion.merged`: boolean
- `documentVersion.removed`: integer, required
- `documentVersion.renamed`: string
- `documentVersion.text`: string, required
- `documentVersion.title`: string, required
- `documentVersion.version`: integer, required

### What reacts

- none

### Routes

- none

### Tools for agents

- `append_document`: its own code · offered where its `offer` decides
- `edit_document`: its own code · offered where its `offer` decides
- `list_documents`: its own code · offered where its `offer` decides
- `read_document`: its own code · offered where its `offer` decides
- `write_document`: its own code · offered where its `offer` decides

### Settings it reads

- `agents`
