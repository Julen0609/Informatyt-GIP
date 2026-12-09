# Git Commit Workflow

Use this workflow when creating a commit for this project.

## Scope

- Commit only files related to the current user-requested change.
- If there are unrelated dirty files : ask the user what to do with it.

## Validation

- Run quick sanity checks relevant to the change when possible.
- If runtime checks are not possible, state it explicitly in the final summary.

## Commit Message Format

Always use a title and a body.

1. Title
- Default (no linked Kanban ticket): imperative mood, concise, includes the scope.
- Linked Kanban ticket: title start with the ticket (`{ID}`), followed by concise scope description.

2. Body
- Use these sections in this exact order:
  - `Summary:`
  - `Tasks:`
  - `Tests:`

## Body Rules

- Linked Kanban ticket: the commit body must mirror the ticket body.
- `Summary:` must be copied from the ticket `## Summary` section.
- `Tasks:` must be sourced from the ticket `## Tasks` list.
- `Tests:` is the only additional section that is not copied from the ticket body.
- `Tests:` must state one of these outcomes:
  - manual user test
  - automated test
  - no test performed
- When no test was performed, `Tests:` must explain why it could not be tested.

## Ticket-Linked Commit Rules

Use these rules whenever the commit is tied to a Kanban ticket:

- Ensure the ticket body is up to date with the final implementation before writing the commit message.
- Use ticket name (`{ID}`) + Short description as the commit title.
- Copy `Summary:` directly from the ticket `## Summary` section.
- Copy `Tasks:` directly from the ticket `## Tasks` list.
- Add a final `Tests:` section that records the validation state for the delivered ticket.

## Language

- Commit title and body must be written in English.

## Example

{Ticket ID} - Short scope description

Summary:
- scope 1
- scope 2

Tasks:
- [x] Task 1
- [ ] Task 2
- [ ] Task 3

Tests:
- No test performed: reason
