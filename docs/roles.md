---
title: Roles
description: "Give an agent a role, write your own, use it in one project or in all, and what to do with the defaults."
---

A role is one thing: its name, such as Reviewer, and what it says. An agent has its role before it at every step, however long
it runs, while what is only said in the conversation is cut short in time. So what an agent should always hold to belongs in its
role.

## Pick one

Pick one where you spawn or edit an agent: press the role, or write a few letters of it, then Enter. The arrow beside
**Agent** in the dock and a new cell have the same list. It says what each role is for and where it is from.

## Change it for one agent

Write in it right there. The line below says that only this agent has it so, and that the saved
role stays as it is. **Back to the saved one** undoes that, and what you wrote can be brought back. It also says when the saved
role was changed or deleted since. A name nobody saved is a role of that agent's own, and an empty field means no role: such an
agent does what you ask of it.

## Save it

Save it with **Save as a role…** or **Save to the role…** below it: over a default it becomes a role of your own. **Manage roles…**, **⋯ → Roles…** and "Roles" in ⌘K
open all of them, to make, edit, rename, copy, move and delete.

## Where a role is offered

| Offered in | Which grids offer it | Who may change it |
| --- | --- | --- |
| **Project** | Those of one project. A new role starts here | Who has Editor in that project |
| **Global** | Every one, in every project | Who has Editor in Pi's Global place |
| **Defaults** | Every one, in every project: these come with Kurowire | Who has Editor in Pi's Global place |

## Good to know

- **Two of one name:** the nearest counts. A project's goes before a global one, and both before a default.
- **Defaults are only a suggestion.** They are small examples, folded below your own roles. Change one like any other:
  it says **Changed**, and **Set back to Kurowire's text** undoes that. Delete one, or all with **Delete all defaults…**. They
  stay deleted after an update and in every project, and after "all" new ones that an update brings don't show up either.
  **Bring the defaults back** has them again, as you had changed them. One you didn't change gets the better text of an update.
- **New agents start with this role** marks a role for that. It then stands in the dialog as you spawn an agent, where you can take
  another or none. A project has one, and all projects together have one; the project's goes first. With none marked, a new
  agent has no role. The first agent on an empty grid is an operator without one, and operators give the role they name.
- **An operator** is a switch where you spawn or edit an agent, not a role. **Operator, without a role** in the arrow beside
  **Agent** spawns one.
- **An agent gets a copy** as it is spawned. Editing, moving or deleting a role changes no agent there is. To give one the new
  text, edit it and press **Back to the saved one**.
- **What isn't saved** is marked **Not saved**, each new role you began too. Closing the window asks before any of it is lost, and
  their page in Pi has it when you come back to it in the same tab.
- **In a cell** nobody spawns agents, whatever their role.
- **Move one** with **Offered in**. A global role that is to be one project's asks first, because the others lose it.
- **Delete one**, and the last twenty of each place stand at the end of the list, where **Put it back** is.
- **Two people at one role:** who saves second is told that somebody saved meanwhile, and says which of the two holds.
- **Operators** can do all of that too, if you ask them: "make the reviewer stricter about tests, for every project". They may
  change what the person who made them an operator may change, a global role or a default too: the guardrail for global notes doesn't hold
  for roles. The role then says which operator changed it and for whom, and
  **Show what it was before** has your words again, to be saved.
- **Put on a grid…** offers the roles of the grid's project. Protocols keep the roles they were saved with.

A project's roles are its "Roles" in Pi's sidebar, and the global ones are in "Kurowire library". Deleting "Roles" there deletes
all of that project's, for good.

## How it uses Pi

- **From Pi:** the rights at each place: Pi says who may change a role of a project or of all projects. Roles stand in Pi's
  sidebar as things of their own.
- **Kurowire adds:** the roles, and that an agent has its role before it at every step: it is a part of its system prompt.
- **Without Kurowire:** a session keeps its conversation, but not its role: that is told only on the grid. Pi has
  instructions of its own for a project.
