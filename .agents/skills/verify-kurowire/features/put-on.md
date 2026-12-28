# Put a session on a grid

A session that is there already goes on a grid in one step, from its menu in Pi's sidebar or from the grid, once the dialog has said what changes for it.

## Sub-features

- `put-who` its name, role, brief and whether it is an operator.
- `put-several` several at once, in one sector, taken back by one undo.
- `put-where` the grid, its sector, or a new grid where the project has none.
- `put-folder` it works in its sector's folder from its next step.
- `put-move` one of another project moves, having said who has access then.
- `put-one` it is on one grid at a time, of every project's, whoever puts it there.
- `put-refused` who may not, a sector that isn't ready, a name that is taken: before anything moves.
- `put-leave` off the grid it works where it did before, however it left.
- `put-back` an undo brings back who can come, and names who can't.
- `put-delete` the grid deleted, having said what becomes of who is on it.

## How to get to it (user POV)

- Pi's sidebar, a session's menu: "Put on a grid…". On a phone, the same in its sheet.
- A grid's right click menu or the dock's ⋯: "Add something already here…", then a session; or tick several, or all that are found.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.
- One test has a second machine (`test/machine/`): a machine of its own to Pi, whose files are this one's.

- **From the session.** Run `verify prove "takes its name, role and whether it is an operator, and shows it there"`. Run `verify prove "is offered on no session that is on a grid already"`. Its card is in view, as it was said. The menu knows the grids the sidebar shows; of any other the dialog says it.
- **From the grid.** Run `verify prove "asks who it is there before it is put on, where one pressed"`. Run `verify prove "finds a session of another project by its name, and brings it"`. It stands on that grid.
- **Several.** Run `verify prove "puts all that were ticked on side by side, each by its own name, and wakes none of them"`. Run `verify prove "takes all of them back by one undo, and does it again"`. Run `verify prove "says once what a move changes for those of another project, and moves them back by the undo"`. Run `verify prove "keeps those that came where one is refused halfway, and says who is missing"`. Run `verify prove "says so where those taken back can't go back to their project"`. Run `verify prove "names whoever can't come, with the reason, and puts the others on"`. Run `verify prove "lists thirty on a phone, to be ticked and put on by a finger"`. No session gets a run by it, and no card lies on another.
- **Who it is.** Run `verify prove "has the name, the role and the brief it is given, and is an operator where that is said"`. It spawns an agent.
- **Its title.** Run `verify prove "keeps its session's title, however its card is called, until a person gives it another name"`. Run `verify prove "says what its card and its session are called, and cuts no title"`. The row in the sidebar has the whole title.
- **Its folder.** Run `verify prove "works in its sector's folder from then on, not in the one it was in"`. Run `verify prove "goes on in the new folder with its next step when it is at work"`. Run `verify prove "comes to the project's machine from another one"`. A file it writes is in the new folder, one of the step before in the old.
- **What the dialog says.** Run `verify prove "picks the sector too, and says so of one that is at work"`. Run `verify prove "moves one of another project there, having said who has access to it then and where it works"`. Who loses access, what it can't reach, and both folders, before it moves.
- **A new grid.** Run `verify prove "makes a grid where the project has none, and leads to it"`. The project has one grid.
- **On one grid.** Run `verify prove "is refused on another, in any project, before it moves there and after"`. Run `verify prove "is refused on another while it is on one in Global, and on the same one again"`. Run `verify prove "is on one when two take it at once, its messaging closed"`. Run `verify prove "stays there when it is taken back on the one it left"`. Run `verify prove "keeps its messaging closed until it is off both where an earlier version had it on two"`. Run `verify prove "isn't told which one to a person who may not see it"`. Run `verify prove "lists nobody who is on another grid, though the sidebar never showed that one, and says which it is"`. One card in all of Pi, and one thing that closes its messaging.
- **Refused before it moves.** Run `verify prove "refuses it for a sector that is still being prepared, or closed"`. Run `verify prove "waits for a sector that is being prepared, and never goes to another one by itself"`. Run `verify prove "refuses it where the folder is gone, and where the session hides what comes from above"`. Run `verify prove "says what machine it leaves, and moves nothing while its new folder isn't there"`. It is in the project it was in.
- **Refused as it settles.** Run `verify prove "stays as it was, and off the grid, where its folder can't change"`. No card, its folder and its messaging as before.
- **Refused to who may not.** Run `verify prove "says that a name is taken before anything is done"`. Run `verify prove "is refused to a person who may not change it, and from another project"`. Run `verify prove "says that one can't change the session, and does nothing"`. Run `verify prove "says why one can't move a session that one may change, and moves nothing"`. Nothing changed.
- **Off the grid.** Run `verify prove "works again where it did before, also once its sector is closed"`. Run `verify prove "works in the project's folder where it was made in a sector's, or the one it had is gone"`. Run `verify prove "is back in its sector's folder when that is undone, or in Core's where the sector is closed"`. Run `verify prove "has a folder that is there when it is brought back from the archive its sector's closing put it in"`. Run `verify prove "stays in a folder a person chose for it meanwhile"`. Run `verify prove "works where it did and writes to other sessions again once its grid is deleted"`. Run `verify prove "writes to other sessions again once it is brought back from the archive, and not once that is undone"`. Run `verify prove "says where one works that is taken off and kept, and asks as it is put back in the middle of that"`. Run `verify prove "says why an undo is refused, never that it was done, and has it to take back still"`. Run `verify prove "says where one works that is taken off and kept, and has it back in its sector by undo"`. A command it runs then works.
- **However it left.** Run `verify prove "is off with the others though Pi has it in its archive, and settled once it is back"`. Run `verify prove "has a folder that is there when Pi had it in its archive as its sector closed"`. Run `verify prove "has a folder that is there when it was on two grids, and its sector on one of them closes"`. Run `verify prove "works where it did when it is taken off while it is still being put on"`. Run `verify prove "is settled as the server starts where that stopped halfway, coming or leaving"`. Run `verify prove "is settled as it is used again where it left a grid of an earlier version"`. Its messaging is open and its folder is there. One that comes back from Pi's Archive has both within five seconds.
- **An undo in part.** Run `verify prove "comes back by an undo without those who can't, and says who and why"`. Run `verify prove "isn't named to a person who may not see it, by an undo"`. Run `verify prove "isn't brought back by an undo once its session was deleted for good, which says so"`. Run `verify prove "takes back who can come, though Pi has one in its archive or another grid has one, and says who can't"`. Run `verify prove "that is refused twice is let go, and one that only asked first is not"`. Who can come is back.
- **Its machine hidden in it.** Run `verify prove "isn't put on the grid, and works where it did"`. Run `verify prove "stays in its sector when it is moved, also twice at once, and the others go"`. Run `verify prove "isn't brought back by an undo, but the others are, and is in Pi's archive again"`. Its card stands where it works, and the others' too.
- **A project in Pi's archive.** Run `verify prove "leaves a project in Pi's archive alone as the server starts, its agents as they were once that is back"`. Its agents go on in their folders.
- **The grid deleted.** Run `verify prove "is deleted from its settings once one says so, having said what becomes of who is on it"`. It names who works where then.
- **The keys.** Run `verify prove "leaves a menu open though the composer of a card that was just put on takes the keys for itself"`. Run `verify prove "has the keys in its first field each time it is opened, from the grid and from the sidebar"`. Three times each: the first alone proves nothing.
- **A low window.** Run `verify prove "keeps what a dialog does in view where the window is low"`. The button can be pressed without scrolling, in this dialog and the others.
- **Phone, dark, neon.** Run `verify prove "is in the session's sheet, and leads to its card"`. Run `verify prove "reads the same in the dark and in neon, over the page as over the grid"`. Look at the pictures.

## Gotchas

- Left to itself the dialog picks the nearest grid: of the session's own project, else of a place above it, else a new one in its project. Another project's is only ever picked by hand.
- The session's row moves into the grid's folder once it is on: look for its card, not its row.
