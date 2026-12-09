---
name: project-tracker
description: Use when starting, planning, executing, and logging development sessions, rating request clarity, and syncing tasks with the Project Tracker MCP server.
disable-model-invocation: false
user-invocable: true
---

# Project Tracker Skill

Always follow the instructions and workflows defined in:
`Obsidian/AI/Generic/Project_Tracker_MCP_Sync.md`

## Key Capabilities & Tools
- `start_dev_session`: Call immediately at the beginning of any work turn to timestamp the session.
- `list_pending_requests`: List active tickets and requests for the project (`b8b568c0-5cfb-478a-8dbd-a4fcfbdf09f7`).
- `rate_requests`: Rate clarity score (1 to 10) for tester or team requests.
- `create_request`: Create clear client-facing patch note items.
- `end_dev_session`: Finalize session with completed requests and accurate time tracking.

