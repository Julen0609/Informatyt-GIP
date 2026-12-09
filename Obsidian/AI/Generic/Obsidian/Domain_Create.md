# Domain Creation Guide

Each application domain has a dedicated folder under `Obsidian/Domains/`.

## Workflow

If a new domain needs to be added :
1. duplicate the `Obsidian/Templates/Template - Folder` in `Obsidian/Domains/`
2. rename the folder `Template - Folder` into `{DomainName}`
3. rename the `Kanban - Template Board.md` into `Kanban - {DomainName}.md`
4. edit `info.md` with
```markdown
---
domain: {DomainName}
prefix: 3-4 letters uppercase acronym of {DomainName}, used to name tickets
aliases: short names used to target this domain
  - DomainName
  - DomainName variant
next_id: 1
---
```
