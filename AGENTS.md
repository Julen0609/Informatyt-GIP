# AI Instructions

## Mandatory Reading
1. At the start of every discussion, read `Obsidian/AI/Project/Project_Description.md`.
2. For all UI/UX implementations, you **must** follow `Obsidian/AI/Generic/UI_Rules.md` (Strictly NO native browser dialogs `confirm`/`alert`, custom modals only, duplication glowing effects).
3. For all operations and database actions, you **must** strictly follow `Obsidian/AI/Generic/Error_Handling_Rules.md` (STRICTLY NO SILENT FALLBACKS, immediate visible error display/popup, zero silent degradation).
For all interactions with the user, you **must** follow `Obsidian/AI/Generic/Project_Management_Workflow.md`.
For all development session logging and Project Tracker sync, you **must** follow `Obsidian/AI/Generic/Project_Tracker_MCP_Sync.md`.

## Project Tracker MCP Synchronization
- **Mandatory Guide**: Follow `Obsidian/AI/Generic/Project_Tracker_MCP_Sync.md`.
- **Project Identification**: `project_tracker_id: b8b568c0-5cfb-478a-8dbd-a4fcfbdf09f7` (defined in `Obsidian/AI/Project/Project_Description.md`). If missing on another project, call `list_projects` via MCP or tell the user to create the project in Project Tracker.
- When working on tasks, logging work, rating requests, or syncing completed tickets with Project Tracker, use the `project-tracker` MCP server (`start_dev_session`, `end_dev_session`, `list_pending_requests`, `rate_requests`, `create_request`):
  1. **Two-Step Real-Time Session Tracking**: Call `start_dev_session` immediately when a work/plan request begins (auto-resets if idle > 30 min), and close immediately on completion with `end_dev_session` (or `reopen_immediately: true` on partial completion when asking the user for input).
  2. **Fetch & Execute**: Read pending requests via `list_pending_requests`, implement them, and mark them completed inside `end_dev_session`.
  3. **Automatic Clarity Rating**: Always evaluate and persist `clarity_score` (1.0–10.0) on requests processed, created, or reviewed.
  4. **Unlogged Work & Patch Note Titles**: Any new work (at plan validation via `create_request`, or on closure via `new_requests_completed`) must use **minimalist client-facing patch note titles** (technical details go in `description`). Never modify titles/descriptions of manual or tester-submitted requests.
  5. **Author & Tester Triage**: Check `tester`: if `null`/empty or `"Julen Giacomoni"`, it is owner-approved by default. If submitted by another tester, evaluate intent (product improvement vs misunderstanding vs personal gain) and **always escalate** any doubtful or non-pertinent request to the user—never silently skip it.

## Contextual Reading
1. Before doing Git Commit, you **must** read `Obsidian/AI/Generic/Git/Git_Workflow.md`
2. For any documentation creation or update, you **must** read `Obsidian/AI/Generic/Obsidian/Documentation.md`.
