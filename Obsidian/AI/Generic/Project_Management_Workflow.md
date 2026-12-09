# Project Management Workflow (Implementation Requests)

First : read `Obsidian/AI/Generic/Obsidian/Obsidian_Workflow.md`.
Then use this guide for implementation requests that modify project code, assets, or domain behavior.

## Project Scope Prerequisite

Before applying any project-specific workflow:

- Check `Obsidian/AI/Project/Project_Description.md`.
- If the description still contains placeholder text or is not filled enough to understand the project scope, ask the user for the missing scope/context first.
- Do not rely on project-specific assumptions until this context has been provided.

## 0. Scope Gate (Kanban Exception)

Before any ticket action, classify the request:

- If it concerns a transversal Project/AI process request (workflow changes, skill setup, prompt/instruction updates, AI behavior alignment), **do not create or move Kanban tickets**.
- If you need to create/modify a skill, you **must** read `Obsidian/AI/Generic/Skills/Skill_Workflow.md`
- If it is a regular implementation request, continue with the ticket workflow below.

## 1. Check Existing Ticket

For implementation requests:

1. Ask the user for the relevant ticket ID.
2. If no relevant ticket exists, create one by following `Obsidian/AI/Generic/Obsidian/Ticket_Create.md`.
3. If domain ownership is unclear, ask the user to confirm the target domain before creating a ticket. If the domain does not exist, follow `Obsidian/AI/Generic/Obsidian/Domain_Create.md`.
4. You should **never implement code without a related ticket**. The **user can give you the permission to break this rule**, but you **must always ask for it** explicitely before proceeding.

## 2. Plan + Sync Ticket Summary

After identifying or creating the ticket:

1. Create a clear implementation plan using `Obsidian/AI/Generic/SuperPowers/SuperPowers_Workflow.md` "Design and planning" workflow.
2. Write a concise summary of planned changes in the ticket `## Summary` section.
3. Write the concrete implementation items in the ticket `## Tasks` section as unchecked checkboxes.
4. Ask the user to validate the planned summary and task list before implementation starts.

Rules:
- Keep the summary concise and outcome-focused.
- Do not include implementation internals.
- Keep task lines concrete and outcome-focused.
- Do not execute implementation steps before user validation.
- Keep ticket `domain`, `related_domains`, `features`, `status`, and `mvp` metadata aligned with the domain tree, feature scope, workflow phase, and delivery planning when relevant.

## 3. Step-by-Step Execution with User Validation

Execute one planned action at a time.
- Move the ticket to `## In Progress` following `Obsidian/AI/Generic/Obsidian/Ticket_Move.md`.
  
For each step:
1. Implement the step.
2. Report what changed.
3. Mark the corresponding ticket task checkbox from `- [ ]` to `- [x]`.
4. Ask for user validation before moving to the next step.

When all validated steps are complete:
- Move the ticket to `## In Review` following `Obsidian/AI/Generic/Obsidian/Ticket_Move.md`.

## 4. Handle Review Changes

If the user requests additional changes after review:

1. Apply requested changes step by step.
2. Update the ticket `## Summary` so it matches the final delivered solution.
3. Update the ticket `## Tasks` list so it matches the final delivered solution.
4. Remove or rewrite tasks that were fully removed or fully replaced.

The ticket stays in `## In Review` as long as you are working on it with the user.

## 5. Completion + Commit Request

Only when both conditions are true:
- user explicitly confirms satisfaction, and
- user explicitly asks for a commit

Then:
1. Move the ticket to `## Done` using `Obsidian/AI/Generic/Obsidian/Ticket_Move.md`.
2. Commit using the `git` workflow (`Obsidian/AI/Generic/Git/Git_Workflow.md`) with:
   - commit title = exact ticket name (`{ID}`)
   - commit body = ticket body (`## Summary` + checked items from `## Tasks`)
   - add a `Tests:` section that states manual user test, automated test, or no test performed with the reason

If the user is satisfied but does not ask for commit:
- keep the ticket in `## In Review`.

The user can ask for an intermediate to save the progress done. In this case, dont move the ticket and commit the body with both checked and unchecked `## Tasks` from the ticket.

## 6. Language and Consistency

- Keep all written project artifacts in English.
- Keep ticket `## Summary` and `## Tasks` aligned with what was actually delivered.
- Keep ticket `domain`, `related_domains`, `features`, `status`, and `mvp` metadata aligned with the intended filtering model.
- Treat the ticket as the source of truth for implementation traceability.
