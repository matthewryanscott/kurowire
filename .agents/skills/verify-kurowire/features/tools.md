# What agents can do on the grid

Agents work the grid by tools: every agent reaches its own, operators build and run crews, and an agent outside a grid can start one.

## Sub-features

- `tool-shared` `assign_task`, `message_agent`, `ask_person` ([Questions](./questions.md)), `report_status`.
- `tool-crew` `spawn_agent`, `change_agent`, `move_agent`, `dismiss`, `bring_back`, `make_cell`, `change_cell`, `dissolve_cell`.
- `tool-grid` `roster`, `check`, `add_uplink`, `cut_uplink`, `add_note`, `change_note`, `show_note`, `take_off_note`, `delete_note`, `take_back`.
- `tool-sector` `open_sector`, `change_sector`, `inspect`, `commit`, `merge_sector`, `close_sector`.
- `tool-whole` `overview` and `tasks`: all of the grid, not only what is one's own.
- `tool-under-way` `stop`, whose run an operator may end, and what becomes of their tasks.
- `tool-again` `protocols`, `run_protocol`, `save_protocol`, `start_daemon`, `change_daemon`, `end_daemon`.
- `tool-roles` `roles`, `save_role`, `delete_role`.
- `tool-surface` `layout`, `place`, `line_up`, `tidy`, `views`, `show`: [Operators arrange the grid](arranging.md).
- `tool-outside` `make`, `begin`, `rename`.

## How to get to it (user POV)

- Ask an operator on the grid, in its card.
- Ask any agent of the project to start a grid.
- Whether they may add agents and merge: Settings, [Guardrails](guardrails.md).

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.
- Scripted models call the tools as real ones would; what a real model makes of their descriptions isn't proven here.

- **Who is there.** Run `verify prove "say who is there: roster, check"`. `roster` has names, roles and places; `check` what one does and said last.
- **All of it.** Run `verify prove "sees the tasks of others: open, waiting and ended, one of them whole, while it is frozen too"`. Run `verify prove "sees every uplink, cell, note and daemon, and names no note it may not open"`. Names for each, and a note it may not open isn't there.
- **Spawn.** Run `verify prove "spawns with a task whose answer comes back, linked to it"`. Run `verify prove "chooses the model and the effort of who it spawns, and changes them"`. The card runs on that model.
- **Who sees a note.** Run `verify prove "say who sees a note: add_note, change_note; what is global is the person's"`. Run `verify prove "gives a note another name, takes it off, and shows it again"`. Run `verify prove "shows nothing that isn't in the project, is no note, or that it or its person can't open, and names none anew"`. The scope on the grid, the document's own name, and the refusals' words.
- **Uplinks and notes.** Run `verify prove "join and part agents and notes: add_uplink, cut_uplink, add_note; what a person cut stays cut"`. A person's cut wins.
- **Agents.** Run `verify prove "change, move and dismiss agents: change_agent, move_agent, dismiss"`. As asked, and its session with it.
- **Back again.** Run `verify prove "comes back by its name as it was: its card, its cell, its uplinks but one a person cut, and what was said"`. Run `verify prove "comes to Core and works in its folder when its sector is closed"`. Run `verify prove "leaves its cell where that is in another sector by now, and stands clear of all else"`. The card is the one it had, and its messaging is closed again. Run `verify prove "is given what comes for it though its former worker is still closing"`. A task given at once gets there.
- **Not back.** Run `verify prove "stays away where operators add nobody, for a person who may not change it, or deleted"`. Run `verify prove "is the person's once they had it back, on the grid or from Pi's archive, whatever they did with it since"`. Run `verify prove "is brought back by the operator that dismissed it, and no other, and acts for that one's person"`. Run `verify prove "comes with all that were named, or none does, and who is the person's meanwhile stays at work"`. Run `verify prove "is put away again, to be brought back still, where another that was named may not come"`. Run `verify prove "stays away, and off the grid, where it can't be given a folder to work in"`. Run `verify prove "is forgotten with its grid"`. Whose session is archived, who is on the grid, and the refusals' words.
- **Cells.** Run `verify prove "group agents: make_cell of those there are, change_cell, and out again"`. Run `verify prove "gives a cell another colour and lead, and dissolves it, its agents still there"`. One card for them, then one each.
- **Words.** Run `verify prove "tell others: message_agent to one, and to all of a cell"`. Each conversation has them.
- **Protocols.** Run `verify prove "run and list protocols: protocols, run_protocol, all uplinked to it"`. Run `verify prove "keeps a crew as a protocol when asked, once by each name"`. The library has one by that name.
- **Roles.** Run `verify prove "sees which there are and where each comes from, by their names and one whole"`. Run `verify prove "makes, changes, moves and deletes any, and a person sees that and has the way back"`. Run `verify prove "tells apart two of one name, and says which there are for one there isn't"`. Run `verify prove "does what the person it acts for may do, and no more; and nothing on a frozen grid"`. Stored under the operator's name and whom it acted for; refused where that person may not.
- **Daemons.** Run `verify prove "keep the clock: start_daemon for itself and another, end_daemon"`. Run `verify prove "changes a daemon, pauses it, has it go on and sends it now, its clock left alone by another name"`. Stored, changed, sent, then gone.
- **Take back.** Run `verify prove "take a task back before its answer: take_back"`. Run `verify prove "takes back what it gave itself, and nobody else's: that is the person's"`. The task is over; another's is refused, and says whose it is.
- **Stop.** Run `verify prove "stops one it spawned at another's task too, but not one a person has a word with"`. Run `verify prove "stops one it spawned and one on its own task, by name or as a cell, and whoever gave the task is told"`. Run `verify prove "leaves what a person asked for, one on another's task, and itself, and says why"`. Run `verify prove "stops one a person talked with before, once it is on something else"`. Run `verify prove "counts the task an agent is on now, not one it has passed on and waits for"`. Run `verify prove "leaves the tasks that wait for one it stops: they are taken up next, and it is told whose"`. Whose session still works, what became of each task, and what the givers read.
- **What a stop leaves.** Run `verify prove "leaves what waits to be read: another's answer, a message, and the older task that waited for them"`. Run `verify prove "ends the run that was looked at, and no other"`. Run `verify prove "is done once when two operators stop it at once, and isn't undone when a person stops it too"`. Run `verify prove "stops the others where one named with them is in Pi's archive, dismisses that one, and closes its sector"`. What the agent reads next, and that it does it once.
- **Its own, however far.** Run `verify prove "ends what it started however far that was passed on, and leaves nobody at work for one it dismissed"`. Run `verify prove "ends a run however long it is"`. A helper of a helper is stopped, or told that nobody waits.
- **A person's work.** Run `verify prove "leaves a person's work that was passed on, while it is away and once its answer is back"`. Run `verify prove "leaves a subagent at what a person asked for, though its agent is through, and what it brings back"`. Run `verify prove "tells a person's work from what came after they stopped it, or it ended without a word"`. Neither a stop nor a dismissal ends it.
- **What work began with.** Run `verify prove "is what it was given in this run, and nothing before it"`. Run `verify prove "is, for an answer, what it was on as it passed that work on"`. Run `verify prove "is, for a subagent and what it brings back, what its agent was on as it was given that"`. Run `verify prove "asks for what was said further back, and can't be told where nothing says it"`. Run `verify prove "goes by what Pi says an input is, not by a heading an agent wrote itself"`. Run `verify prove "takes back the task itself, and no message that begins as it does"`. A person, tasks by their ids, or unknown.
- **Put away at work.** Run `verify prove "puts nobody away whose work isn't its own to end: not by a dismissal, a close or a merge that closes"`. Refused as a whole while one of them has work under way, its own, a subagent's or passed on, that isn't the operator's to end; the agent goes on, and the grid is as it was. Who does nothing may go.
- **What they are told.** Run `verify prove "are told again only of what changed: nothing for a report, the agents for one more, the roles for one saved"`. Run `verify prove "comes in pieces, and what changes on the grid renews the one that tells of it"`. The system entries in the agent's conversation, each under its piece's name.
- **Sectors.** Run `verify prove "work on sectors: inspect, commit, close_sector with its recovery, merge_sector where allowed"`. Run `verify prove "opens a sector, spawns on it, has it report, and may merge and close it when allowed"`. Run `verify prove "refuse a merge that would conflict, both sides as they were"`. Run `verify prove "open a sector as asked, and leave nothing where one can't be"`. Checked in git itself.
- **A sector's name.** Run `verify prove "give a sector another name: change_sector, its branch and folder as they were, who works there told"`. Run `verify prove "refuse a sector's new name: taken, Core's, or from an agent that is no operator"`. The grid and git, what the agent there is told, and the refusals' words.
- **More of it.** Run `verify prove "see what another said last and whom it waits on, spawn with a task nobody titled, and keep a few as a protocol"`. Run `verify prove "rename: nobody by that name, and who there is"`. The answer names who there is.
- **Off the grid.** Run `verify prove "are told so when a person takes them off the grid while they work"`. The tool is refused.
- **Not an operator.** Run `verify prove "an agent that is no operator has none of its tools, and one taken off the grid none at all"`. Run `verify prove "is refused by the server to an agent that is no operator, and changes nothing while the grid is frozen"`. They aren't in its list, and the server refuses each.
- **What it is told.** Run `verify prove "leave an operator told of each tool it has by its name, and of none that it hasn't"`. With and without what a person keeps to themselves.
- **From outside.** Run `verify prove "makes a grid of its own and starts a crew it describes: make, begin"`. Run `verify prove "is started by an agent only where it may make sessions itself"`. Run `verify prove "is refused to an agent that makes it in its session, which is told where to make it"`. Run `verify prove "is started by an agent with a crew it describes, each on the model it says"`. The grid is there, its operator told.
- **Sessions off the grid.** Run `verify prove "tell every agent that a session off the grid is out of its reach, and how the person puts it there"`. A piece of its own: what agents were told before isn't sent again.

## Gotchas

- Use one script for each agent: changing a model's script in the middle of a test can skip an answer.
- `assign_task`, `message_agent`, `report_status`, `spawn_agent` and `open_sector` are called by themselves, `make`, `begin`, `rename` and all others only in a script (Pi's Code Mode). Called by itself, one of those fails without a word of the grid's. `verify do agent` knows which is which.
- Whether a real model finds them is tried by hand: [A small crew on a real model](../references/real-crew.md).
- A refusal comes back as `{ refused }`, not as an error.
