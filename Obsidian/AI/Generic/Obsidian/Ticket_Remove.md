# Ticket Remove Guide

## 1. Prerequisites

- The precise ticket to remove.
- Naming convention: `{ID}`.
- `ID` format is `{PREFIX}{3-digit id}` and is enough to identify a ticket uniquely.

## 2. Ask for confirmation

- Report: the complete card title as found in the board, and the note file path that will be deleted
- Ask the user to confirm before proceeding
- Do not delete anything until confirmed

## 3. Remove the card from the board

Board path : `Obsidian/Domains/{DomainFolder}/Kanban - {DomainName With Spaces}.md`

- Delete the card line from whichever column it is currently in.
- Do not modify any other line in the board file.

### 4. Delete the note file

Note path : `Obsidian/Domains/{DomainFolder}/Kanban Notes/{Current Numbered Phase}/{ID}.md`

- Delete the matched file from the subfolder that matches the current board column
- If no file found : report the missing note

### 5. Confirm

- Report exactly what was removed : card title and note file path (or note that no file was found)
- Do not modify `next_id` in `info.md` â€” IDs are never reused after deletion



