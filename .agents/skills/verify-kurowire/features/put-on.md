# Put a session on a grid

A session that is there already goes on a grid in one step, from its menu in Pi's sidebar or from the grid, once the dialog has said what changes for it.

## Sub-features

- `put-who` its name, role, brief and whether it is an operator.
- `put-where` the grid, its sector, or a new grid where the project has none.
- `put-folder` it works in its sector's folder from its next step.
- `put-move` one of another project moves, having said who has access then.
- `put-refused` who may not, one on a grid already, a name that is taken.

## How to get to it (user POV)

- Pi's sidebar, a session's menu: "Put on a grid…". On a phone, the same in its sheet.
- A grid's right click menu or the dock's ⋯: "Add something already here…", then a session.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.
- One test has a second machine (`test/machine/`): a machine of its own to Pi, whose files are this one's.

- **From the session.** Run `verify prove "takes its name, role and whether it is an operator, and shows it there"`. Run `verify prove "is offered on no session that is on a grid already"`. Its card is in view, as it was said.
- **From the grid.** Run `verify prove "asks who it is there before it is put on, where one pressed"`. Run `verify prove "finds a session of another project by its name, and brings it"`. It stands on that grid.
- **Who it is.** Run `verify prove "has the name, the role and the brief it is given, and is an operator where that is said"`. It spawns an agent; its session has the card's name.
- **Its folder.** Run `verify prove "works in its sector's folder from then on, not in the one it was in"`. Run `verify prove "goes on in the new folder with its next step when it is at work"`. Run `verify prove "comes to the project's machine from another one"`. A file it writes is in the new folder, one of the step before in the old.
- **What the dialog says.** Run `verify prove "picks the sector too, and says so of one that is at work"`. Run `verify prove "moves one of another project there, having said who has access to it then and where it works"`. Who loses access, what it can't reach, and both folders, before it moves.
- **A new grid.** Run `verify prove "makes a grid where the project has none, and leads to it"`. The project has one grid.
- **Refused half way.** Run `verify prove "says what machine it leaves, and what was refused, once it moved and yet isn't on"`. Run `verify prove "stays as it was, and off the grid, where its folder can't change"`. It is where it is said to be, and a second press goes on.
- **Refused.** Run `verify prove "says that a name is taken before anything is done"`. Run `verify prove "is refused while it is on a grid already, this one or another of the project"`. Run `verify prove "is refused to a person who may not change it, and from another project"`. Run `verify prove "says that one can't change the session, and does nothing"`. Run `verify prove "says why one can't move a session that one may change, and moves nothing"`. Nothing changed.
- **Phone, dark, neon.** Run `verify prove "is in the session's sheet, and leads to its card"`. Run `verify prove "reads the same in the dark and in neon, over the page as over the grid"`. Look at the pictures.

## Gotchas

- Left to itself the dialog picks a grid of the session's own project, or a new one there: another project's is only ever picked by hand.
- The session's row moves into the grid's folder once it is on: look for its card, not its row.
