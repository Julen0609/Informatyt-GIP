# Ticket Move Guide

## Phases

| Board column    |
|-----------------|
| `## Unplanned`  |
| `## Planned`    |
| `## In Progress`|
| `## In Review`  |
| `## Done`       |

## 1. Prerequisites

- The precise ticket to move.
- Naming convention for normal tickets: `{ID}`.
- `ID` format is `{PREFIX}{3-digit id}` and is enough to identify a normal ticket uniquely.
- Unplanned cards may have no ID and may use a free-form title.
- the new phase

## 2. Move the ticket

If moving an Unplanned card to `## Planned`:
   - an Unplanned card may not follow any convention at all, so create a new ticket following the workflow : `Obsidian/AI/Generic/Obsidian/Ticket_Create.md`
   - Insert the data of the Unplanned card into the new standard ticket
   - confirm with the user the new ticket created is correct
   - if new ticket is validated, delete the Unplanned card note from `Kanban Notes/0 - Unplanned/` and remove the old board card (no need confirmation of the user)

Normal workflow :
1. Remove the card line from its current column
2. Append it at the end of the target column (before the next `##` heading or end of file)
3. Move the note file from the current numbered phase folder to the matching target numbered phase folder
4. Update the note frontmatter `status:` so it matches the target phase exactly
5. If moving to `done`:
   - Change the checkbox from `- [ ]` to `- [x]`
   - Open the corresponding note file in `Kanban Notes/4 - Done/`
   - Set `Done: {YYYY-MM-DD}` in the note frontmatter with today's date
6. If moving away from `done` back to any other phase:
   - Change the checkbox from `- [x]` back to `- [ ]`
   - Clear the `Done:` field in the note frontmatter

Archive workflow :
1. Remove the card line from the current board column
2. Move the note file to `Kanban Notes/5 - Archives/`
3. Update the note frontmatter `status: Archives`
4. Leave the ticket out of active Kanban boards

## 3. Rules

- Unplanned cards must be promoted to `## Planned` before entering the normal workflow.
- Active ticket notes must always live in the subfolder matching the board column.
- Active ticket `status` must always match the board column and active note subfolder.
- Numbered folder mapping:
  - `0 - Unplanned` -> `## Unplanned`
  - `1 - Planned` -> `## Planned`
  - `2 - In Progress` -> `## In Progress`
  - `3 - In Review` -> `## In Review`
  - `4 - Done` -> `## Done`
  - `5 - Archives` -> archived tickets removed from active Kanban boards and marked with `status: Archives`
- Active project-wide ticket views must exclude `status: Archives` explicitly so malformed statuses still surface in `Other`.
- Free movement - any phase transition is allowed without confirmation once the ticket has a standard ID.
- Checkbox state: `- [ ]` for all phases except `done`, `- [x]` for `done` only.
