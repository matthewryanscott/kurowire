# Cells

A cell is a group of agents on one card who all reach each other and can be given a task as one: with or without an operator who leads it, a goal and shared notes, and each still open to be read beside its row.

## Sub-features

- `cell-make` from a marquee, from roles, empty.
- `cell-edit` name, goal, lead, colour, notes.
- `cell-members` in and out by dropping, by the row's menu.
- `cell-reader` one of it beside the rows, or large.
- `cell-work` one task for all, stop all.
- `cell-end` dissolve or remove, once one says so; undo.

## How to get to it (user POV)

- Select agents, then `cell` (⌘G) or a card's menu "Group into a cell".
- A right click on the bare grid, "New cell".
- The cell's own ⋯ or a right click on its head; `ungroup` (⇧⌘G).
- A press on a row; a double click on it for large. In its foot: spawn one, its notes, give it something to do.
- Agents: `make_cell`, `change_cell`, `dissolve_cell`.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Group.** Run `verify prove "makes one card of the agents a marquee takes in, led by the operator among them, and renames it"`. Run `verify prove "groups agents into a cell, and the menu offers what one can do"`. Run `verify prove "is one card where its agents were, a row for each, and nothing of theirs beside it"`. One card, a row for each.
- **Make one.** Run `verify prove "is made by a right click on the bare grid, where it was pressed"`. Run `verify prove "is made of roles, and one from the grid, with a note and who leads it"`. It stands where it was asked for.
- **Edit from its menu.** Run `verify prove "groups from the menu, sees to the cell from its own, and dissolves it"`. Run `verify prove "forgets a new name on Escape"`. Goal, lead and colour are stored.
- **Edit one of it.** Run `verify prove "edits one of it, which can't be an operator there"`. The form offers no Operator.
- **In and out.** Run `verify prove "takes an agent in by dropping it there, and lets one out by its row"`. Run `verify prove "takes an agent dropped in it, and stays when that one is taken out"`. Run `verify prove "spawns one in it by its button"`. Run `verify prove "stays with nobody in it, takes new agents, and lets each go to a place of its own"`. Run `verify prove "lets who leaves it stand beside it, clear of all else, and stays with nobody in it"`. The rows are who is in it.
- **Its operator.** Run `verify prove "lets an operator dropped on it lead it instead, from where it was"`. Run `verify prove "is led by the operator among those grouped, who reaches all of it, and all of it them"`. Run `verify prove "has no operator in it, however one comes"`. No operator is ever a row.
- **Undo both ways.** Run `verify prove "puts back a drop into a cell and out of it by the words on them"`. By the word, by ⌘Z, and again by ⇧⌘Z.
- **Regrouped.** Run `verify prove "puts agents grouped anew back in the cell they were in"`. The old cell, whole.
- **Names.** Run `verify prove "names a cell with the caret put where one presses, and gives new ones names of their own"`. Run `verify prove "says that a cell's name is taken before anything is done, by a cell or an agent"`. Run `verify prove "gives a cell nobody named, or whose name is taken by now, a free one, and never fails for that"`. Run `verify prove "give no two cells one name, nor a cell an agent's, and are told a name that is free"`. Run `verify prove "holds agents and cells to one rule, and leaves two that have one name already as they are"`. Run `verify prove "say which two there are where a grid of before has two cells of one name, and take neither"`. No cell has the name of another or of an agent; a grid of before that has two opens as it was.
- **Change of mind.** Run `verify prove "takes back a choice of roles, of who joins and of notes before a cell is made"`. Only what is still chosen is in it.
- **Reach.** Run `verify prove "joins a cell's members, and a link to the cell reaches each"`. Who is in it reaches the others.
- **Read one.** Run `verify prove "opens one of it beside the others, to be read and written to there, and closes it"`. Run `verify prove "opens one of it large by a double click on its row, and from beside the rows"`. The conversation of that row.
- **At the window's edge.** Run `verify prove "moves the view along when what opens beside a cell's rows would be off the window"`. Run `verify prove "moves the view as far as it must to show a card whole, and no further"`. All of it is in the window.
- **As one.** Run `verify prove "gives the cell something to do as one, or tells all of it"`. Run `verify prove "is made by an operator with a goal and a note, takes a task as one, and answers for all"`. Run `verify prove "gives a task to who has nothing to do, else to its first"`. One answer for the cell.
- **At work.** Run `verify prove "sparks between two of it as they give each other work"`. Run `verify prove "spawns one more by its foot, and stops all of it at once"`. The spark goes; nobody runs after Stop.
- **Who answers.** Run `verify prove "goes to who answers for a cell from the word on it"`. The one asked is open beside the rows.
- **Notes.** Run `verify prove "is given a note by dropping it on it, and reads it no more by its notes' menu"`. Run `verify prove "reads a note given by its menu, goes to it, and makes one for it"`. The chip in its foot, the others behind "+1".
- **Nothing covered.** Run `verify prove "leaves the foot of a cell as it is: what can be given to it has a place of its own"`. Run `verify prove "does so with one of the cell read beside it, and with no notes"`. Run `verify prove "covers nothing in a cell's head and rows, nor on a card, open and collapsed, nor in the list of sectors"`. Run `verify prove "reaches all of a cell's foot by the keys"`. Run `verify prove "does all that in neon, too"`. Run `verify prove "covers nothing in a cell and its rows, selected or not"`. No words, signs or buttons lie over each other, at rest or pointed at.
- **Its rows.** Run `verify prove "lie over nothing at any width, pointed at or not, and the name is cut last"`. Run `verify prove "do so in neon, whose letters are wider"`. Run `verify prove "say all of it beside them after a moment, over no neighbour"`. Run `verify prove "have a relative in a card's head: its name is whole before a word on how it does"`. From 240 to 480 pixels, with everything a row can have.
- **Move.** Run `verify prove "moves by its head, and is put back by undo"`. Run `verify prove "moves to another sector whole, or lets who moves alone go"`. Whole, or that agent alone.
- **From afar.** Run `verify prove "shows itself from afar with nothing of its rows through it, and no card changes its colour"`. Only its name, how many are in it, their faces and how it does.
- **End.** Run `verify prove "dissolves the cell with a right click, its agents beside it, and has it back whole"`. Run `verify prove "is dissolved and put back as it was, and goes with its sector"`. Run `verify prove "goes when it is dissolved, and lets who is in it stay"`. Run `verify prove "goes when it is dissolved, and comes back by undo"`. Run `verify prove "is removed with its agents by Delete, and put back by undo"`. Run `verify prove "lets one out by its row's menu, and is removed with who is left, for good or by undo"`. As it was after undo.
- **From before 0.7.** Run `verify prove "grows from a frame around cards, where the frame was, its operator beside it"`. Old frames are cells.

## Gotchas

- An undo of the grouping dissolves the cell, so it asks as well.
- Zoomed out below 80%, a cell shows its far face and its rows can't be pressed: press the cell, which has them from 50% on, or zoom in first.
- Two members reach each other without an uplink; none is drawn.
