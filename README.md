# Obsidian and AI: an automated project management workflow

- On the one hand, **Obsidian** is a tool originally designed to manage `.md` notes inside a vault, using **frontmatter metadata** to organize them into **Kanban boards** or structured **Dataviews**.

- On the other hand, **AI assistants** are particularly good at handling `.md` files and following instructions to apply consistent **patterns**.

So the core idea is simple: what if you combined these two tools into an **AI-assisted project management workflow**?

What I propose here is a **project management workflow powered by Obsidian for the user-facing side, centralized in the codebase for Git integration, and automated by AI**:
- a **centralized documentation library** (functional and technical specifications, architecture and operations notes, Excalidraw and Mermaid diagrams, design reference folders, and more)
- a **centralized AI skills repository** that becomes provider-agnostic once set up, with one canonical workflow in Obsidian and automatic replication of matching skills to every supported AI client present in the project
- an **automated Kanban workflow** handled through conversation with the AI
- **synchronization** between **Git commit messages** and their associated **Kanban tickets**
- **project management embedded into the codebase**, so every part of a delivered feature is committed together (documentation, tickets, and code)

---

**1 - Installation**

Prerequisites:
- Download [Obsidian](https://obsidian.md)
- Your coding AI client (this setup currently works with Claude Sonnet/Opus 4.5 and Codex GPT 5.3)

Then choose the installation path that matches your project.

- If your project does not already contain AI configuration files (`CLAUDE.md`, `AGENTS.md`, and/or skills folders):
  1. Copy the whole repository content at the root of your project.

- If your project already contains AI configuration files:
  1. Copy the `/Obsidian` directory at the root of your project.
  2. Copy the two skills `project-management` and `superpowers` into the skills directory used by your AI client.
  3. Merge the content of `CLAUDE.md` or `AGENTS.md` into your existing configuration.

Notes:
- If you already have `superpowers`, this wrapper does not conflict with it. It only provides a single entry point that routes to the sub-skills stored in `/Obsidian`. If you do not know SuperPowers, here is the official link: [SuperPowers](https://github.com/obra/superpowers)
- `CLAUDE.md` and `AGENTS.md` are intentionally aligned so the same workflow can be shared across clients.
- Skill authoring is also part of the process: the canonical workflow lives in `Obsidian`, and the AI manages the replication of matching skill entries for each supported client runtime present in the project.

Finally, open **Obsidian**, load the `/Obsidian` directory as a vault, and allow the local configuration when prompted.

Installation complete.

---

**2 - Usage**

An `Example - Network` domain is included to demonstrate the structure. Feel free to explore it, then delete it once you no longer need it.

Inside `Obsidian/Domains`, you will find the full project management structure.

A **domain** represents a functional scope of your application. It can be a feature area, a subsystem, or any coherent work perimeter you want to manage separately.

Each domain contains:
- its own documentation
- its tickets, grouped by workflow phase
- a dedicated Kanban board
- an `info.md` file used by the AI to store the ticket prefix and generate unique ticket IDs

At the root of `Obsidian/Domains`, two `.base` files provide project-wide views managed by Obsidian itself:
- `Documentation - Project.base` lists all documentation notes
- `Kanban - Project.base` lists all tickets across every domain

These global views are useful for project-wide tracking, while the domain Kanban boards stay small enough for the AI to handle efficiently.

In practice, you can ask the AI to:
1. **Create a domain**
   - it will ask for the domain name and a short prefix (used to generate the unique IDs of related tickets)
   - it will create the full folder structure from the template
2. **Create a new ticket**
   - it will ask whether the ticket belongs in `Unplanned` or `Planned`
     - `Unplanned` is for loose ideas without strict ticket conventions
     - `Planned` follows the standard workflow with an ID, description, summary, tasks, and optional metadata such as `related_domains`, `features`, and `mvp`
3. **Manage an existing ticket**
   - it will ask for the ticket ID
   - it can update the ticket content
   - it can move the ticket across workflow phases
4. **Create a Git commit linked to a ticket**
   - the commit title will use the ticket ID and a short scope
   - the commit body will be generated from the ticket content
   - the commit will save the code and all Obsidian files related to the feature
   - intermediate commits are also supported, including unchecked tasks when relevant
5. **Create or update a skill**
   - it will create or update the canonical workflow document in `Obsidian/AI/Generic` or `Obsidian/AI/Project`, depending on scope
   - it will create minimal skill files that point to that canonical document
   - it will replicate the matching skill files to each supported AI client present in the project so every runtime consumes the same source of truth from `Obsidian`

Simple usage rules:
- prefer going through the AI for any structural modification (creation, move, rename, metadata update, domain update, or workflow transition)
- manual edits should be limited to plain human-readable prose when you are sure they will not affect metadata or file organisation
- avoid manually editing ticket metadata unless you know exactly what you are doing
- avoid drag-and-drop phase changes inside Kanban boards, because Obsidian will move the card visually but will not update the ticket frontmatter or file location
- if the AI stops following the workflow correctly, ask it to reload the `project-management` skill

The expected flow is simple: let the AI handle the project management mechanics, while you focus on discussing, refining, and validating the work.

---

**3 - Typical first prompts**

When you open the first discussion in a fresh project, start by giving the AI a minimal amount of project context. At the very least, describe:
- what the project is
- its main domains or feature areas
- the tech stack

Typical opening prompts can look like this:

1. **Describe the project**
   - "Let's initialize the project context. The project is a co-op survival game, the main domains are combat, unit AI, inventory management, and quests. The stack is Unity 6+ with ECS in C#."
2. **Create the first domain**
   - "Create a domain called Inventory with the prefix INV."
3. **Create a first ticket**
   - "Create an Unplanned ticket for a quick idea about stack splitting."
4. **Start structured work**
   - "Create a Planned ticket for item rarity support."
5. **Continue from an existing ticket**
   - "We will continue the work on ticket INV003."

This small intro is enough to avoid the AI hallucinating your project perimeter from thin air like an overconfident intern on day one.

---

**4 - Limitations**

This workflow is convenient, but it is not magic. A few limits matter in practice:

- **Do not move cards manually in Kanban boards**
  Obsidian will happily move a card visually, but it will not update the underlying file location, the ticket status metadata, or the frontmatter fields expected by the workflow.
- **The `.base` views depend on metadata**
  Global project views only work because tickets and documents carry the expected frontmatter. If metadata is missing, outdated, or manually broken, the `.base` files stop being reliable.
- **This is not a multi-user workflow**
  It assumes one person driving the process through one AI conversation at a time. If several people or several AI sessions edit the same vault concurrently, you should expect conflicts, drift, or wonderfully stupid race conditions.
- **The workflow depends on the AI**
  In practice, creation, movement, renaming, metadata updates, and workflow transitions should go through the AI. That also means the full workflow depends on access to your AI client and, in most setups, an internet connection.

Obsidian still works offline as a note-taking tool, of course. What you lose without the AI is the automated workflow discipline, which is kind of the whole gimmick here.

---

If you want more context about the design of this workflow and the reasoning behind it, including:
- why the setup uses small Kanban boards per domain alongside centralized `.base` project views
- how the centralized skill management approach works
- how project-specific coding conventions can be embedded into the vault

you can read the full devlog post:
https://keilthar.github.io/devlog/en/Tools/Obsidian

(et pour les francophones : https://keilthar.github.io/devlog/fr/Outils/Obsidian)
