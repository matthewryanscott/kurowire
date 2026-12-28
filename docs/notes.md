---
title: Notes
description: "Shared memory in Markdown that you and your agents edit, and who sees each note."
---

![Four notes, Roadmap, Tasks, Ideas and Context, beside two agents who read and write them.](media/memory.webp)

A note is a Markdown document of the project. You write in it on the grid, and agents read and edit it with Pi's own document
tools, all at the same time. The tag beside its name says which agents are told that it exists:

| Visible to | Which agents | For example |
| --- | --- | --- |
| **Global** | Every agent on every grid, in any project. They read it, you edit it | A house style, your accounts and servers, how you like to work |
| **Grid** | Every agent on this grid, in all its sectors | A roadmap, tasks, decisions |
| **Linked** | Agents with an uplink to it, or whose cell has one, and operators | A draft, the notes of one investigation |

- **Change it:** press the tag, or right-click the note. Agents are told from their next step. A new note is for the whole
  grid, one you make from a cell's menu for that cell.
- **How large it is:** one an agent adds is as large as its text needs, wider for a table or for code. What is longer than a
  card scrolls. As agents write more in it, it grows as far as there is room around it. Drag its corner, and it stays the
  size you gave it; undo that, and it grows again. An agent can choose a size too.
- **A global note** lives in Pi's own Global place, so it also stands at the top of Pi's sidebar. Another grid can show it:
  **N** lists the global notes that aren't there yet. Agents see them whether or not a grid shows them.
- **Back to one grid:** its document moves back into this project. If grids of other projects show it, Kurowire asks first,
  because they lose it.
- **One the project has already:** an operator can put a document, a board or a widget on the grid too, if you can open it, give
  a note another name and take it off again.
- **Who may choose:** making a note global is for a person who may put things in Pi's Global place. An operator can choose
  between Grid and Linked.
- **Who may edit:** every agent that sees a note can edit it, but not a global one. What stands there holds in every project,
  so it is yours to change. **Settings → This grid → Agents may edit global notes** lets the agents of that one grid do it
  too. Everybody else's edits are refused, those of sessions on no grid as well.
- **Delete it:** right-click the note, **Delete note…**. Its document goes too, for everyone and from every grid, and Pi can't bring
  it back. It asks first and says where else the note is shown. **Take off the grid…** only removes the card. You can delete what
  Pi lets you delete where it lives. An operator can do it if you ask, on its own grid; a global note only where you allow
  agents to edit those. The activity, under **Everything**, says who deleted what.
- An uplink to a note that everyone sees changes nothing about who sees it. It tells that agent that the note is meant for it.

An agent is told a note's name, not its text: it opens what it needs. To keep a global note out of one project, use **Hide**
in that project's Settings in Pi.

## How it uses Pi

- **From Pi:** the document, its editor, and the tools agents read and edit it with. Boards and widgets that stand on a grid
  are Pi's as well.
- **Kurowire adds:** a place on the grid, who is told of a note, and the lock on global notes. The lock holds for every
  agent in your Pi, on a grid or not.
- **Without Kurowire:** the documents stay in the project, or in Pi's Global place, and can be read and edited there.
