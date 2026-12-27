# Roles

A role is a name and what it says: what an agent does and how it goes about it. A person picks one for an agent, changes it for that agent alone, or saves it for the project or for every project. Operators do the same when asked. An agent keeps its copy.

## Sub-features

- `role-pick` from a list one searches, by mouse or keys: in an agent's dialog, the dock, a new cell, "Put on a grid…".
- `role-own` another text for one agent, a role nobody saved, and the way back to the saved one.
- `role-manage` make, edit, rename, copy, move, delete, put back.
- `role-place` a project's, a global one, a default: the nearest of a name counts.
- `role-rights` who may change which, by Pi's own rights; two people at one role.
- `role-operator` what an operator changed, and what it was before.
- `role-defaults` those that come with Kurowire: changed, deleted, all at once, brought back.
- `role-first` the one new agents start with, of a project and of all.
- `role-lasts` an agent has its role before it at every step, however long it runs.

## How to get to it (user POV)

- The Role box in "Spawn an agent", "Edit role and name…" and "Put on a grid…"; the arrow beside Agent in the dock; "Add an agent by role" in a new cell.
- "Manage roles…" and "New role…" at the foot of each list; "Edit role…", "Edit a copy…", "Save as a role…", "Save to the role…" under what a role says.
- `roles` in Pi's command menu; the dock's … menu, "Roles…"; the gear, "Roles". All three open the section of [the settings](./settings.md).
- "Roles" of a project and "Kurowire library" in Pi's sidebar.
- Agents: `roles`, `save_role`, `delete_role`; `spawn_agent` and `begin` by a role's name.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Pick one.** Run `verify prove "is one with what it says: picked from a list that says what each is for and where it is from"`. Run `verify prove "is given by the keys alone: a few letters, Enter, and Enter once more"`. Run `verify prove "goes up and down its list by the arrows, and Escape shuts that alone"`. Run `verify prove "takes by Enter a role whose name fits, and not one that only says the word"`. Run `verify prove "takes the marked one by Tab, and goes on to what it says"`. The agent has the role, what it says, and whether it is an operator.
- **For one agent.** Run `verify prove "says when it is changed for one agent, leaves the saved one as it is, and goes back to it"`. Run `verify prove "is one of its own where nobody saved it: with a text of its own, or that of the one before"`. Run `verify prove "can be none: emptied, an agent has no role and does what one asks of it"`. Run `verify prove "keeps all that was written for an agent, however many roles are picked after it"`. Run `verify prove "tells a text of one's own from what the role said earlier, and says when the saved one is gone"`. The agent's text is another, the saved one the same.
- **In a cell.** Run `verify prove "is given in a cell without the ability to spawn, whichever way one comes to an operator's"`. The agent has what the role says, and is no operator.
- **Save one.** Run `verify prove "saves what one wrote for an agent as a role of the project, and has one's own Builder for the default"`. Run `verify prove "makes one from the list with the name one looked for, and gives it to the agent"`. One role by that name, and what was typed about the agent still there.
- **Manage them.** Run `verify prove "makes, renames, copies and moves one, and asks before other projects lose it"`. Run `verify prove "deletes one only once one says so, and puts it back"`. Run `verify prove "folds the defaults below one's own, changes one in its place, and sets it back"`. Run `verify prove "puts back what was deleted, under another name where its own is taken, and keeps only the last ones"`. What is stored, and where.
- **Defaults.** Run `verify prove "deletes all defaults by one question, and brings them back"`. Run `verify prove "is changed for every project, and is Kurowire's again once it says the same"`. Run `verify prove "is deleted and put back as any other, and whoever has it keeps it"`. Run `verify prove "goes with all of them at once and comes back with them, changed as it was"`. Run `verify prove "is for who may change what is global: others read it, and don't hear of those that are gone"`. Run `verify prove "is changed and deleted by an operator its person asks, who has the way back"`. Only what was done to them is stored, in `default-store.ts`.
- **New agents.** Run `verify prove "has new agents start with the role one marks, where one can take another or none"`. Run `verify prove "is one of a project and one for every project, the project's first, and another takes its place"`. Run `verify prove "is told to an operator, which marks one if its person asks, and spawns by the role it names"`. The dialog has it, and an operator's spawn doesn't. The first agent on an empty grid has none.
- **A later version's.** Run `verify prove "is there for who deleted some, and not for who deleted all"`. Run `verify prove "reaches those nobody changed, and leaves those somebody did, though it has them no more"`. `verify upgrade` changes and deletes some and starts Pi again.
- **What isn't saved.** Run `verify prove "keeps what one wrote in one while one looks at another, and asks before all of it is left"`. Run `verify prove "asks at every way out while anything is unsaved, in a role one isn't looking at too"`. Run `verify prove "lists each new role one has begun until it is saved, and a copy takes the place of none"`. Run `verify prove "keeps what one wrote on their page for when one comes back, by Pi's sidebar or after a reload"`. Nothing written goes without a question, or it is there when one comes back.
- **Find one.** Run `verify prove "goes through them by the arrows, and finds one by what it says"`. Run `verify prove "opens by the command, and refuses a name that is taken"`. Run `verify prove "has a page in its project, and one in Global with the protocols of every project"`. The one that is open is the one the keys are on.
- **Fifty, and little room.** Run `verify prove "can be picked, opened and saved on a phone"`. Run `verify prove "can be picked, opened and saved in a low window"`. All of the list in the window, nothing wider than it, Save in view wherever one has scrolled to, and the list opened where the agent's role is.
- **Where one counts.** Run `verify prove "is its project alone, or every one, and the nearest of a name is the one that is meant"`. Run `verify prove "moves between the project and all of them, and stays the same role"`. Run `verify prove "is made once for a project, however many save its first at once"`. Run `verify prove "goes along as its project moves into another, counts below it, and is back once that is brought back"`. Run `verify prove "goes with its library, and the next role brings another"`. Run `verify prove "starts a crew in the roles saved where it goes, not in the defaults alone"`. The agent spawned by the name has that one's text.
- **Who may.** Run `verify prove "is who has Editor where it is kept: others see it, and are refused past the page too"`. Run `verify prove "shows a global one as it is, with who can change it, and makes a copy of the project's"`. Run `verify prove "reads them on their page, with nothing to press that would be refused"`. Refused by the server, and not offered on the page.
- **Two at one role.** Run `verify prove "refuses what was written over a role somebody saved or deleted meanwhile, and takes it once that is seen"`. Run `verify prove "says who saved or deleted one while one writes in it, and leaves to them which holds"`. Run `verify prove "refuses a second role of one name in a place, and lets each of two from before be changed"`. Nothing is lost without being said.
- **An operator's change.** Run `verify prove "says what an operator changed, and has the way back to what a person had written"`. Run `verify prove "tells what it was before to who can put it back, and to nobody who couldn't read it there"`. The person's words are back, however often it was changed, and nobody else reads them. What it does by its tools is in [What agents can do](./tools.md).
- **However long.** Run `verify prove "stands in every request whole and once, however often the conversation was cut short, and after a handoff"`. Run `verify prove "is the new one alone once it was changed and the conversation was cut short after that"`. What the model was sent has the role once.
- **From before 0.16.** `verify upgrade`: the roles of every earlier release are there, two of one name too.
- **Of the project around it.** Run `verify prove "shows a role of the project around it as that, and changes it for all in there"`. It is changed where it is kept.

## Gotchas

- A role's name is a field one writes in: `h.role("Tester")` writes it and presses Enter. A press on it opens the list.
- A global role is every test's of the same server: take it away again.
- "Saved by" and "Made by" come a moment after the save, with the list.
