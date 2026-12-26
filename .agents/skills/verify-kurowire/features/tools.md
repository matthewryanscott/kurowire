# What agents can do on the grid

Agents work the grid by tools: every agent reaches its own, operators build and run crews, and an agent outside a grid can start one.

## Sub-features

- `tool-shared` `assign_task`, `message_agent`, `report_status`.
- `tool-crew` `spawn_agent`, `change_agent`, `move_agent`, `dismiss`, `bring_back`, `make_cell`, `change_cell`, `dissolve_cell`.
- `tool-grid` `roster`, `check`, `add_uplink`, `cut_uplink`, `add_note`, `change_note`, `show_note`, `take_off_note`, `take_back`.
- `tool-sector` `open_sector`, `change_sector`, `inspect`, `commit`, `merge_sector`, `close_sector`.
- `tool-whole` `overview` and `tasks`: all of the grid, not only what is one's own.
- `tool-under-way` `stop`, whose run an operator may end, and which tasks it takes back.
- `tool-again` `protocols`, `run_protocol`, `save_protocol`, `start_daemon`, `change_daemon`, `end_daemon`.
- `tool-outside` `make`, `begin`, `rename`.

## How to get to it (user POV)

- Ask an operator on the grid, in its card.
- Ask any agent of the project to start a grid.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.
- Scripted models call the tools as real ones would; what a real model makes of their descriptions isn't proven here.

- **Who is there.** Run `verify prove "say who is there: roster, check"`. Names, what each does, what it said last.
- **All of it.** Run `verify prove "sees the tasks of others: open, waiting and ended, one of them whole, while it is frozen too"`. Run `verify prove "sees every uplink, cell, note and daemon, and names no note it may not open"`. Names for each, and a note it may not open isn't there.
- **Spawn.** Run `verify prove "spawns with a task whose answer comes back, linked to it"`. Run `verify prove "chooses the model and the effort of who it spawns, and changes them"`. The card runs on that model.
- **Who sees a note.** Run `verify prove "say who sees a note: add_note, change_note; what is global is the person's"`. Run `verify prove "gives a note another name, takes it off, and shows it again"`. Run `verify prove "shows nothing that isn't in the project, is no note, or that its person can't open"`. The scope on the grid, the document's own name, and the refusals' words.
- **Uplinks and notes.** Run `verify prove "join and part agents and notes: add_uplink, cut_uplink, add_note; what a person cut stays cut"`. A person's cut wins.
- **Agents.** Run `verify prove "change, move and dismiss agents: change_agent, move_agent, dismiss"`. As asked, and its session with it.
- **Back again.** Run `verify prove "comes back by its name as it was: its card, its cell, its uplinks but one a person cut, and what was said"`. Run `verify prove "comes to Core and works in its folder when its sector is closed"`. Run `verify prove "stays away where operators add nobody, where it is on another grid, for a person who may not change it, or deleted"`. The card is the one it had, to the last field.
- **Cells.** Run `verify prove "group agents: make_cell of those there are, change_cell, and out again"`. Run `verify prove "gives a cell another colour and lead, and dissolves it, its agents still there"`. One card for them, then one each.
- **Words.** Run `verify prove "tell others: message_agent to one, and to all of a cell"`. Each conversation has them.
- **Protocols.** Run `verify prove "run and list protocols: protocols, run_protocol, all uplinked to it"`. Run `verify prove "keeps a crew as a protocol when asked, once by each name"`. The library has one by that name.
- **Daemons.** Run `verify prove "keep the clock: start_daemon for itself and another, end_daemon"`. Run `verify prove "changes a daemon, pauses it, has it go on and sends it now, its clock left alone by another name"`. Stored, changed, sent, then gone.
- **Take back.** Run `verify prove "take a task back before its answer: take_back"`. Run `verify prove "takes back what it gave itself, and nobody else's: that is the person's"`. The task is over; another's is refused, and says whose it is.
- **Stop.** Run `verify prove "stops one it spawned and one on its own task, by name or as a cell, and whoever gave the task is told"`. Run `verify prove "leaves one a person talks with, one on another's task, and itself, and says why"`. Run `verify prove "stops one a person talked with before, once it is on something else"`. Whose session still works, and what the giver of the task reads.
- **Put away at work.** Run `verify prove "puts nobody away whose work isn't its own to end: not by a dismissal, a close or a merge that closes"`. The agent goes on, and the grid is as it was.
- **Sectors.** Run `verify prove "work on sectors: inspect, commit, close_sector with its recovery, merge_sector where allowed"`. Run `verify prove "opens a sector, spawns on it, has it report, and may merge and close it when allowed"`. Run `verify prove "refuse a merge that would conflict, both sides as they were"`. Run `verify prove "open a sector as asked, and leave nothing where one can't be"`. Checked in git itself.
- **A sector's name.** Run `verify prove "give a sector another name: change_sector, its branch and folder as they were, who works there told"`. Run `verify prove "refuse a sector's new name: taken, Core's, or from an agent that is no operator"`. The grid and git, what the agent there is told, and the refusals' words.
- **More of it.** Run `verify prove "see what another said last and whom it waits on, spawn with a task nobody titled, and keep a few as a protocol"`. Run `verify prove "rename: nobody by that name, and who there is"`. The answer names who there is.
- **Off the grid.** Run `verify prove "are told so when a person takes them off the grid while they work"`. The tool is refused.
- **Not an operator.** Run `verify prove "an agent that is no operator has none of its tools, and one taken off the grid none at all"`. Run `verify prove "is refused by the server to an agent that is no operator, and changes nothing while the grid is frozen"`. They aren't in its list, and the server refuses each.
- **From outside.** Run `verify prove "makes a grid of its own and starts a crew it describes: make, begin"`. Run `verify prove "is started by an agent only where it may make sessions itself"`. Run `verify prove "is started by an agent with a crew it describes, each on the model it says"`. The grid is there, its operator told.

## Gotchas

- Use one script for each agent: changing a model's script in the middle of a test can skip an answer.
- A refusal comes back as `{ refused }`, not as an error.
