# Ticket Creation Guide

Use this workflow when creating a new Kanban ticket in Obsidian.


## 1. Find the domain associated
- Look domains listed inside the folder `Obsidian/Domains`
- If there is doubt about the domain concerned by the ticket, ask the user to confirm it

## 2. Classify the request

Choose the target column before creating anything:
- `## Unplanned` if the user wants to capture something they are not ready to plan yet
- `## Planned` if the user already wants a normal implementation ticket

## 3. Create an Unplanned card

Use this path when the request is intentionally not planned yet.

- Do not read or modify `info.md`
- Do not consume an ID
- Keep the note title free-form

Create the note file:
- Path: `Obsidian/Domains/{DomainFolder}/Kanban Notes/0 - Unplanned/{Unplanned_Title}.md`

- Template:
```markdown
---
ID:
Description:
domain: {DomainFolder}
related_domains: []
features: []
status: Unplanned
mvp:
Created: {YYYY-MM-DD}
Done:
---

## Summary
Short description of what this unplanned item could become if it is later planned.

## Tasks
- [ ] 

## References
- 
```
- `Description` should be a short subject label for the ticket only and is the human-readable title of the ticket
- `domain` must match the owning domain folder name exactly
- `related_domains` can stay empty unless the ticket should also be surfaced when filtering another impacted domain
- `features` can stay empty until the user wants to classify the concrete feature slices covered by the ticket
- `status` must be set to `Unplanned`
- `mvp` can stay empty until the ticket is assigned to a delivery batch
- `Created` must be today's date in `YYYY-MM-DD` format
- `Done` is left empty
- `## Summary` captures the planned intent with the actual `what` and `why`
- `## Tasks` contains the concrete execution items for the ticket
- Each task line should use a checkbox: `- [ ]` before implementation, `- [x]` once delivered
- `References` should point to documentation related to the task. Same as the ticket summary, they should be specified with the user when relevant

Add the card to the Kanban board:
- Board path: `Obsidian/Domains/{DomainFolder}/Kanban - {DomainName With Spaces}.md`
- Find the `## Unplanned` section
- Append this line at the end of the Unplanned list (before the next `##` heading or end of file):
  `- [ ] [[{Unplanned_Title}]]`

## 4. Create a Planned ticket

Use this path when the user already wants a normal implementation ticket.

- Open `Obsidian/Domains/{DomainName}/info.md` to get the `prefix` and `next_id` needed for the ticket creation.
- Example: `prefix` -> `NAV` (domain abbreviation) and `next_id` -> `5`

Generate the ticket name:
- ID template: `{PREFIX}{3-digit id}` (example: `NAV005`)
- Ticket file name template: `{ID}.md`
- Example: `NAV005.md`

Create the note file:
- Path: `Obsidian/Domains/{DomainFolder}/Kanban Notes/1 - Planned/{ID}.md`

- Template:
```markdown
---
ID: {ID}
Description:
domain: {DomainFolder}
related_domains: []
features: []
status: Planned
mvp:
Created: {YYYY-MM-DD}
Done:
---

## Summary
Short description of what this ticket will deliver.

## Tasks
- [ ] 

## References
- 
```
- `Description` should be a short subject label for the ticket only and is the human-readable title of the ticket
- `domain` must match the owning domain folder name exactly
- `related_domains` can stay empty unless the ticket should also be surfaced when filtering another impacted domain
- `features` can stay empty until the user wants to classify the concrete feature slices covered by the ticket
- `status` must be set to `Planned`
- `mvp` can stay empty until the ticket is assigned to a delivery batch
- `Created` must be today's date in `YYYY-MM-DD` format
- `Done` is left empty
- `## Summary` should contain the actual `what` and `why`
- `## Summary` should be validated by the user before implementation starts
- `## Tasks` contains the concrete execution items for the ticket
- Each task line should use a checkbox: `- [ ]` before implementation, `- [x]` once delivered
- `References` should point to documentation related to the task. Same as the ticket summary, they should be specified with the user when relevant

You must ask explicitely to the user for the content of `related_domains`, `features` and `mvp`. They can be left empty if they are not needed.

Add the card to the Kanban board:
- Board path: `Obsidian/Domains/{DomainFolder}/Kanban - {DomainName With Spaces}.md`
- Find the `## Planned` section
- Append this line at the end of the Planned list (before the next `##` heading or end of file):
  `- [ ] [[{ID}]]`
- The link text is the file name without `.md`

## 5. Update info.md

- Increment `next_id` by 1 in the domain's `info.md`
- Write the updated value back to the `next_id` field
