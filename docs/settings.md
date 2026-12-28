---
title: Settings
description: "The one window with all settings: this grid, roles, protocols, the system prompt and the look."
---

The gear at the top right, or **⋯ → Settings…**, opens all of them in one window. **Roles…** and **Protocols…** open it at theirs.

| Section | What is there | Whom it applies to |
| --- | --- | --- |
| **This grid** | [Guardrails](guardrails.md), limits, Frozen, Delete this grid… | This grid |
| **Roles** | [Every role](roles.md), to make, edit, copy, move and delete | This project, or every project. Each role says which |
| **Protocols** | The saved [protocols](protocols.md), to put on the grid or to delete | Every project |
| **System prompt** | Kurowire's text to read, and yours to write | Every agent on this grid |
| **Look** | [The theme](themes.md), in all of Pi or only on the grid, and every agent collapsed | Only you, on this device |

What you wrote and didn't save is still there when you come back from another section, and closing the window asks before it is
lost. Who may only look at the grid can read all of it and change only the look.

## This grid

| Setting | What it does | From the start |
| --- | --- | --- |
| **Operators may spawn agents** | They add agents without you. Off: they can ask you to | On |
| **Most agents on the grid** | Operators add no more once there are so many. You still can | No limit |
| **Operators may merge sectors** | They merge a sector whose work is committed, without conflicts | Off |
| **Agents may push** | They push branches and open pull requests with your git sign-in. Off: they are told not to | Off |
| **Agents may edit global notes** | They change what agents in every project read | Off |
| **Most messages an hour** | A stop for agents that keep each other busy. Tasks count too | No limit |
| **Frozen** | Holds messages, tasks and daemons | Off |
| **Delete this grid…** | Asks first. Sessions, notes, folders and branches stay | |

A limit is saved as you leave its field. An empty field means no limit.

## Look

| Setting | What it does | From the start |
| --- | --- | --- |
| **Where the theme goes** | All of Pi, or only the grid | All of Pi |
| **Whether the theme is light or dark** | As Pi is, light or dark. For themes that have both | As Pi is |
| **Collapse every agent** | Cards say how their agents do, without the conversation | Off |

Each theme is on the page [Themes](themes.md).

## System prompt

**Settings → System prompt** has what every agent on the grid reads, three texts in this order: Kurowire's own, which you can
read and nobody can change; its role; and yours, a text you write for all agents on this grid. They read yours from their
next step. It is a request like any other of yours: tools, limits and guardrails stay as they are. Empty it to take
it back. Protocols don't carry it, and no agent can change it.

## How it uses Pi

- **From Pi:** the system prompt of a session, which takes pieces from plugins, and who may edit the grid.
- **Kurowire adds:** the window, and its own pieces of the system prompt.
- **Without Kurowire:** agents aren't told any of it. Pi has instructions of its own for a project or for everything.
