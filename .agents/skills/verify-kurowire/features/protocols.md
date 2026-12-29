# Protocols and the library

A protocol is a saved crew to start again, kept in the library for every grid. What comes with Kurowire are defaults: small examples one may change and delete. Roles have [a page of their own](./roles.md).

## Sub-features

- `protocol-save` what is on the sector, or what is selected where that is two or more.
- `protocol-run` put it on a grid or a new sector.
- `protocol-delete` any, and all defaults at once; the defaults come back.
- `protocol-rename` another name and what it is for.
- `protocol-replace` saved again under its name.
- `library` its own page.

## How to get to it (user POV)

- `protocols` (`B`), the dock's Protocols button, the start page: the section of [the settings](./settings.md), the New sector dialog.
- Dock ⋯ "Save as protocol".
- "Kurowire library" in Pi's sidebar.
- Agents: `protocols`, `run_protocol`, `save_protocol`.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Save, run, delete.** Run `verify prove "saves the sector as a protocol, puts it on again, and deletes it"`. Run `verify prove "puts a protocol on, saves the grid as one, and undoes a removal"`. The same crew twice, uplinks too.
- **Undone.** Run `verify prove "puts a protocol on from the start page, and Undo takes all of it off again"`. Run `verify prove "opens the protocols with the keys on none of them, and undoes one put on beside others"`. Its agents, cells and notes go once one says so; Enter alone puts nothing on.
- **Laid out.** Run `verify prove "is laid out with no card on another, each cell as one"`. Run `verify prove "stands a large crew on both sides of its operator, what nothing joins below"`. Run `verify prove "gathers a crew around its operator, never on top of anything, the first ones beside it"`. Nothing overlaps.
- **What comes with it.** Run `verify prove "leaves an operator's work to its brief: it needs no role, and the ability is told as one"`. Run `verify prove "has protocols that each put the parts together in another way, with no card on another"`. Run `verify prove "puts every protocol it comes with on one grid, whole, with names nobody has twice"`. No operator is told how to work by Kurowire; the other roles bring a brief that one can change.
- **As described.** Run `verify prove "lets an operator said to be in a cell lead it, and says what a cell is for and reads"`. Run `verify prove "takes a role's own brief, whatever case a name is in, and keeps what each runs on"`. Run `verify prove "refuses a name used twice, and one nobody has"`. The plan's words are what is made.
- **From the list of them.** Run `verify prove "saves the sector as a protocol from the list of them, and moves an agent, going after it"`. The save dialog opens.
- **Drawn.** Run `verify prove "draws a protocol's uplink to one of a cell as one to the cell"`. The line is there. Run `verify prove "draw a protocol with each name inside its card, in every theme"`. The longest ends in dots.
- **Its model gone.** Run `verify prove "put a crew on whose model is gone since: on the project's own"`. The crew is there, each in its role.
- **The library.** Run `verify prove "lists the protocols on the library's page, and deletes one's own"`. Run `verify prove "opens the library, and lists what comes with it"`. The same ones as in the settings.
- **Changed.** Run `verify prove "renames a protocol, a default too, and sets that back"`. Run `verify prove "asks before a protocol takes the place of the one of its name"`. It is the same protocol, by its id.
- **Defaults.** Run `verify prove "deletes and brings back the default protocols, and invites to save the first of one's own"`. Run `verify prove "is renamed, saved over and deleted, and all of them at once, for every grid"`. No grid offers them, and an operator is told which there are.

## Gotchas

- A protocol keeps no conversations and no uncommitted work, only who and how.
