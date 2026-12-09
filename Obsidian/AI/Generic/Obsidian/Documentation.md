# Documentation Guide

Documentation is always related to a domain. It includes :
- technical specifications
- functional specifications
- architecture files
- diagrams

Path: `Obsidian/Domains/{DomainFolder}/Documentation/{DocType} - {DocName}.md`

Required frontmatter:

```yaml
---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: {DomainFolder}
  related_domains: []
  features: []
  doc_type: {spec_func|spec_tech|arch|design}
  doc_format: {note|excalidraw|mermaid|gallery}
---
```

- `MetaDataBase.domain` must match the owning domain folder name exactly
- `MetaDataBase.related_domains` stores optional secondary impacted domains as a list
- `MetaDataBase.features` stores the concrete feature slices covered by the document as a list
- `MetaDataBase.doc_type` describes the document purpose and is the main project-wide filter for documentation views
- `MetaDataBase.doc_format` describes the authoring format of the document
- For regular Markdown documents, use `doc_format: note`
- For Obsidian Excalidraw files, use `doc_format: excalidraw`
- For Mermaid-driven Markdown documents, use `doc_format: mermaid`
- For future image aggregator documents, use `doc_format: gallery`
- Standard docs and schemas should use `cssclasses: hide-doc-metadata` so their metadata stays hidden in the note UI
- Future `gallery` aggregator notes should omit `hide-doc-metadata` so their user-facing DataviewJS parameters remain visible
- Additional frontmatter fields may coexist outside `MetaDataBase` when a document needs user-facing DataviewJS parameters or other local configuration

## 1. Format the file name

- Ask the user for the documentation name `{DocType} - {DocName}.md`

| Type | What is contains |
|--------|-------------|
| `spec_tech` | describe how a domain is implemented |
| `spec_func` | describe what the domain is, the logic around it and its goals |
| `arch` | global architecture of a domain, including systems and workflows |
| `design` | artistic intent, presentation direction, or other non-implementation design material |

- They should be `.md` files (exception for diagrams that can have another format)
- No ID prefix - doc notes do not consume an ID from `info.md`
- File naming can stay human-oriented or legacy-prefixed, but `MetaDataBase.doc_type` and `MetaDataBase.doc_format` are the source of truth for filtering
- Use `cssclasses: hide-doc-metadata` for standard docs and schemas (`note`, `excalidraw`, `mermaid`), and omit it for interactive `gallery` aggregators

## 2. Create the documentation file

Two cases:

### Case A - Empty doc (user will fill it in manually)

```markdown
---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: {DomainFolder}
  related_domains: []
  features: []
  doc_type: {doc_type}
  doc_format: note
---

# {Title}

## Overview

## Design Decisions

## Open Questions

## Integration Points

## Rejected Approaches

## References
- 
```

### Case B - Conversation summary (agent fills it in)

Use this when the skill is called at the end of a design conversation.
The agent writes the full content from the conversation, structured as follows:

```markdown
---
cssclasses:
  - hide-doc-metadata
MetaDataBase:
  domain: {DomainFolder}
  related_domains: []
  features: []
  doc_type: {doc_type}
  doc_format: note
---

# {Title}

## Overview
One paragraph summarising what this domain is and what problem it solves
for the player or the system.

## Design Decisions
Bulleted list of decisions made during the discussion, each with a short rationale.
- **Decision:** [what was decided] - [why]
- **Decision:** [what was decided] - [why]

## Open Questions
Unresolved points flagged during the discussion that need future answers.
- [Question] - [context / why it matters]

## Technical Constraints
Technical constraints or unknowns that shaped the design choices.
- [Constraint] - [impact on design]

## Integration Points
How this domain connects to or depends on other systems.
- [System] - [nature of the dependency or interaction]

## Rejected Approaches
What was considered and discarded, and why. Preserves the reasoning so it
is not revisited unnecessarily.
- **[Approach]:** [why it was rejected]

## References
- [[related ticket or doc]]
```

## 3. Add the card to the Documentation column

- Board path: `Obsidian/Domains/{DomainFolder}/Kanban - {DomainName With Spaces}.md`
- Find the `## Documentation` section
- Append this line at the end of the Documentation list:
  `- [ ] [[{Title_With_Underscores}]]`
- The link text is the file name without `.md`

### Rules

- Doc notes are design records, not chat transcripts - write conclusions, not dialogue
- Doc cards live in `## Documentation` only - never in `## Unplanned`, `## Planned`, `## In Progress`, `## In Review`, or `## Done`
- `info.md` is not modified (no ID increment)
- If a doc for the same title already exists, ask the user for a new name. Never overwrite a document without user permission.
- Docs explain **why** and **what triggers what** - not **how it is written**. Never list variable names, field names, enum values, or exact constants. Those live in the scripts; duplicating them inflates context for no gain.
- Reference code files by path when pointing to where data or logic lives (e.g. "defined in `{FileName}.cs`"). Do not quote or reproduce their contents.
- Explain the global logic and the links between features and systems. A reader should understand what a system does, what triggers it, and what it affects - not how it is implemented line by line.
- When normalising an existing document, add or update `MetaDataBase` so `domain`, `related_domains`, `features`, `doc_type`, and `doc_format` stay aligned with project-wide documentation views.


