---
title: Agents
description: "Spawn agents, choose their model, write to them, take them off, and put a session you have on a grid."
---

An agent is a card with a Pi session of its own: its own context, model and [role](roles.md).

![The dialog to spawn an agent: its name, its role, whether it is an operator, a first message and its model.](media/spawn.webp)

## Spawn one

- Press **A**, or **Agent** in the bar at the foot. The arrow beside it lists the roles.
- Or drag an uplink from a card and let go over empty space.
- Or ask an [operator](operators.md) to do it.

You give it a name, a role if you like, a first message if you like, and a model. Left open, it has the project's own model.
Each name is on a grid once.

## Work with one

- **Write to it:** select it and press Enter.
- **Open it large:** press F. Its menu has **Open its session**, which goes to it in Pi.
- **Change it:** its menu edits its name, role, model and effort, and whether it is an operator. That counts from its next step.
- **Move it** to another [sector](sectors.md) by dropping its card there.
- **Take it off:** select it and press Backspace. That asks first, and [Undo](grid.md#undo) brings it back.

## Put a session on a grid

- **From the session:** in Pi's sidebar, its menu has **Put on a grid…**. Pick the grid, say its name, its role and whether
  it is an operator. Where its project has no grid yet, one is made for it.
- **From the grid:** right-click it, or **⋯** in the dock, and **Add something already here…**. It lists the project's sessions,
  and those of other projects as you search. Who is on a grid already isn't listed.
- **Several at once:** tick them in that list, or **Tick all**, then **Put … on the grid**. They go to one sector, side by side,
  each by its own title, without a role unless you pick one for all. None of them is an operator, and none starts working by it.
  The dialog says once what changes for all of them, and names whoever can't come, and why. One Undo takes all of them off,
  and moves back those that came from another project.

The dialog says what changes for the session before you do it, and refuses what can't be done before anything moves:

- **Its folder.** From its next step it works where its sector does: in the project's folder, or in the sector's worktree. A
  step it is on is finished where it began. What it changed before stays there. One on another machine comes to the project's.
- **Its project**, if the grid is in another one. The session moves there, and with that whoever has access to that project gets
  access to it. The dialog names who gets access and who loses it, and what the session can't reach any more. It takes the same
  rights as **Move to…** in Pi.
- **Whom it writes to.** On the grid it reaches the agents it has an uplink to, an operator all of them, and no other session.
- **Its name.** Another name you give it is its session's too. A title that is too long for a card, or a name somebody there has
  already, changes on the card alone.

You need Editor in the session. **A session is on one grid at a time**, of all the projects in this Pi: take it off one to put it
on another.

**Off the grid** a session works where it did before it came, and one that was made there in the project's folder. So it never
stays behind in the worktree of a sector that is closed later. Undo puts it back in its sector, or in Core where that sector is
closed by then. If it is at work, taking it off and putting it back ask first where that changes its folder.

It gets all of that back whichever way it leaves: taken off, archived with its sector or in Pi, or with the grid itself. In
Pi's Archive nothing can be done with a session, so one that is there has it a few seconds after you restore it.

**Undo** brings back whoever can come. It names those who can't, because they are on another grid by now or in another
project, and says why.

**Delete a grid** with **Settings → This grid → Delete this grid…**, which says first what becomes of everyone on it, or by its
menu in Pi's sidebar, which asks in Pi's own words. Its agents' sessions, its notes and its sectors' folders and branches stay.
There is no undo.

## How it uses Pi

- **From Pi:** the session, with its model, tools, files, archive and rights. The list of models is Pi's, too.
- **Kurowire adds:** a place on the grid, a role, uplinks, and the folder of its sector. On a grid an agent's messages to
  other sessions are off, so that uplinks are the one way between agents.
- **Without Kurowire:** every agent is still a session in its project, with all that was said. Its own subagents work on a
  grid and off it.
