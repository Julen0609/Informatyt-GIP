# Skill Workflow

Use this workflow when creating or updating AI skills in this project.

## Goal

Keep one canonical process in Obsidian and make all AI clients consume the same guidance.

## Scope Decision

Before writing anything, decide where the workflow documentation belongs:
- `Obsidian/AI/Generic/` for cross-project or reusable workflows.
- `Obsidian/AI/Project/` for project-specific workflows and constraints.

Rule:
- If the process is likely reusable in other projects, place it in `Generic`.
- If it depends on this project's architecture, naming, or folder conventions, place it in `Project`.

## Use Superpowers Skill First

When available, use a dedicated superpowers skill for skill authoring before manual writing.

Priority order:
1. `sp-writing-skills`
2. `skill-creator`

If none is available:
- continue manually using this workflow,
- and state that the superpowers helper was unavailable.

## Canonical Documentation First

Always write or update the canonical workflow document first in Obsidian.

Requirements:
- Documentation must be in English.
- Keep steps explicit, actionable, and deterministic.
- Include expected file paths and naming rules.

## SKILL.md Pattern

`SKILL.md` files must stay minimal and point to the canonical Obsidian document.
Do not duplicate workflow content in `SKILL.md`.

Template:

```markdown
---
name: <skill-name>
description: <short purpose>
disable-model-invocation: <true|false>
user-invocable: true
---

Read `Obsidian/AI/<Generic|Project>/<Path_To_Workflow>.md`
```

## Multi-Agent Consistency

If the client has multiple AI agents setups :
- Create/update matching skill entries for each client runtime (for example `.codex/skills/...` and `.claude/skills/...`).
- Ensure all files/folders are identicals, pointing to the same Obsidian document.
  
## Validation Checklist

Before finishing:
- Canonical doc exists in the correct Obsidian scope (`Generic` or `Project`).
- `SKILL.md` files only reference the doc and do not duplicate logic.
- Paths in `Read ...` are correct.
- Content is in English.
- Both AI runtimes are aligned when applicable.
