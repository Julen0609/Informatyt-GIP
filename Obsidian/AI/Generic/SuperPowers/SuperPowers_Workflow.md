# SuperPowers Workflow

Use this document as the canonical entry point for the SuperPowers skills stored in `Obsidian/AI/Generic/SuperPowers/`.

## Goal

Provide a single workflow map that explains:
- which SuperPowers skill to use,
- when to use it,
- and how skills chain together during delivery.

## Skill Catalog (Use Cases)

| Skill                            | Primary use case                                                               |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `using-superpowers`              | Start-of-session discipline: discover and apply relevant skills before acting. |
| `brainstorming`                  | Design and align on approach before implementation work.                       |
| `writing-plans`                  | Create a detailed implementation plan from an approved design/spec.            |
| `executing-plans`                | Execute a written plan in the current session with checkpoints.                |
| `subagent-driven-development`    | Execute independent plan tasks via delegated subagents.                        |
| `dispatching-parallel-agents`    | Run 2+ independent tasks concurrently.                                         |
| `test-driven-development`        | Implement feature/bugfix work with Red-Green-Refactor discipline.              |
| `systematic-debugging`           | Investigate bugs, failing tests, and unexpected behavior before fixing.        |
| `requesting-code-review`         | Request structured review before merge/finalization.                           |
| `receiving-code-review`          | Process review feedback rigorously before applying changes.                    |
| `verification-before-completion` | Verify tests/checks before claiming completion.                                |
| `using-git-worktrees`            | Create isolated worktrees for feature execution.                               |
| `finishing-a-development-branch` | Close out implementation and choose merge/PR/cleanup flow.                     |
| `writing-skills`                 | Create or update skills with a disciplined validation workflow.                |
| `ini`                            | Reinitialize SuperPowers local skill set and naming safely.                    |

## Recommended Flow by Phase

1. Session start:
- `using-superpowers`

2. Design and planning:
- `brainstorming`
- `writing-plans`

3. Implementation:
- `test-driven-development`
- `executing-plans` or `subagent-driven-development`
- `dispatching-parallel-agents` (when tasks are independent)

4. Debug and stabilize:
- `systematic-debugging`

5. Review cycle:
- `requesting-code-review`
- `receiving-code-review`

6. Verification and finish:
- `verification-before-completion`
- `finishing-a-development-branch`

## Special Skills

- `using-git-worktrees` is optional but recommended before large or isolated feature work.
- `writing-skills` and `ini` are maintenance skills for the skill system itself, not day-to-day feature implementation.

## Source of Truth

- Skill definitions and detailed instructions live in each local `SKILL.md` under `Obsidian/AI/Generic/SuperPowers/<skill>/`.
- This file is a routing guide and should stay concise.
