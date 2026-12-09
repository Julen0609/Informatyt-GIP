# Obsidian Workflow Guide

## Obsidian Vault

The Obsidian Vault stores all project documents :
- documentation : functional/technical specifications, designs, architecture, code explanation, schemas
- project management : Kanban, ticket notes, ToDo list
- AI markdowns (`.md` files)

The vault root is `Obsidian/` at project root. All files are tracked by git, including settings, plugins, and snippets.

## Domain Structure

Each application domain has a dedicated folder under `Obsidian/Domains/`:

| File                                    | Content                                                |
| --------------------------------------- | ------------------------------------------------------ |
| `info.md`                               | agent state : prefix, aliases, next_id counter         |
| `Kanban - {DomainName With Spaces}.md ` | Kanban board                                           |
| `Documentation/ `                       | free-form architecture and design docs                 |
| `Kanban Notes/`                         | Ticket notes, stored in one subfolder per Kanban phase |

## Kanban board columns:
- `## Documentation` for design and architecture notes only
- `## Unplanned` for lightweight ideas that are not ready to enter the normal ticket workflow
- `## Planned`, `## In Progress`, `## In Review`, `## Done` for the normal ticket workflow

## Kanban note folders:
- `Kanban Notes/0 - Unplanned/`
- `Kanban Notes/1 - Planned/`
- `Kanban Notes/2 - In Progress/`
- `Kanban Notes/3 - In Review/`
- `Kanban Notes/4 - Done/`
- `Kanban Notes/5 - Archives/`

## Folder rules:
- An active ticket note must be stored in the subfolder that matches its current Kanban column
- Unplanned notes may use a free-form title and text
- Normal tickets keep the `{ID}.md` naming once they enter `Planned`
- Moving a ticket between board columns also moves its note file to the matching subfolder
- `5 - Archives` is reserved for archived ticket notes that are intentionally removed from active Kanban boards

## Ticket metadata:
- `domain` stores the owning domain name exactly as written on the domain folder
- `related_domains` stores optional secondary impacted domains as a list
- `features` stores the concrete feature slices addressed by the ticket as a list
- `status` stores the current workflow phase and must match the board column and note subfolder for active tickets
- `mvp` stores the delivery batch this ticket belongs to and can stay empty until a batch is defined
- `domain` is the primary owner field for the ticket
- `related_domains` is optional and only used when a ticket has meaningful cross-domain impact
- `features` is optional and lets a ticket describe one or more concrete product-level features inside its owning domain
- project-wide views may also expose a combined domain filter built from `domain` and `related_domains`
- archived tickets use `status: Archives`, live in `Kanban Notes/5 - Archives/`, and are intentionally excluded from active project-wide Kanban views

## Rules for `## Unplanned`:
- Unplanned cards do not consume an ID
- Unplanned cards may use a free-form format (title and text inside) instead of the standard ticket convention
- When an Unplanned card is promoted to `## Planned`, it must be reformatted into the standard ticket format and assigned the next available ID

## Ticket ID Format

- Format : `{PREFIX}{3-digit zero-padded number}` - e.g. `NTW004` for the 4th ticket about network
- IDs are unique and used to find an existing ticket
- IDs are never reused after deletion
- The `next_id` counter lives in the domain's `info.md` and is incremented on every new normal ticket

## AI markdowns

All AI-specific documentation should be stored in `Obsidian/AI`. It includes:
- coding convention
- project description
- agents design
- skills

AI-specific implementation should point to docs inside `Obsidian/AI` and not duplicate data, including:
- `AGENTS.md` / `CLAUDE.md` at project root
- skill files
- agent files

Example: AI clients should have a skill `obsidian` implemented like this:
```markdown
---
name: obsidian
description: manages obsidian folders and files, which includes Kanban tickets and documentation across domain folders. Use when creating, moving or deleting Kanban tickets/cards, or creating documentation, notes or schema for the projet.
disable-model-invocation: true
user-invocable: true
---

Read `Obsidian/AI/Generic/Obsidian/Obsidian_Workflow.md`
```

Two folders are available:
- Generic: project-agnostic documentation (skills, conventions, procedures)
- Project: project-specific documentation

## Documentation

| User request                     | Obsidian link     | Procedure to read                                   |
| -------------------------------- | ----------------- | --------------------------------------------------- |
| `create a domain`                | [[Domain_Create]] | Obsidian/AI/Generic/Obsidian/Domain_Create.md       |
| `create a ticket`                | [[Ticket_Create]] | Obsidian/AI/Generic/Obsidian/Ticket_Create.md       |
| `move a ticket`                  | [[Ticket_Move]]   | Obsidian/AI/Generic/Obsidian/Ticket_Move.md         |
| `remove a ticket`                | [[Ticket_Remove]] | Obsidian/AI/Generic/Obsidian/Ticket_Remove.md       |
| `create or edit documentation`   | [[Documentation]] | Obsidian/AI/Generic/Obsidian/Documentation.md       |
