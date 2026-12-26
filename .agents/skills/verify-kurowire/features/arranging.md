# Operators arrange the grid

An operator, which can't see the grid, reads where everything stands, puts it elsewhere, and shows the person something. The person can take back what it arranged, and is never taken from what they do.

## Sub-features

- `arrange-read` `layout`, `views`.
- `arrange-place` `place`, `line_up`, `tidy`, and `at`, `width` and `height` of `spawn_agent`, `make_cell` and `add_note`.
- `arrange-show` `show`.
- `arrange-undo` a step of the person's own, also after they were away.
- `arrange-back` back to where they looked.

## How to get to it (user POV)

- Ask an operator, in its card: "put Ann right of Bob", "tidy up this sector", "show me the reviewers".
- The words it leaves on the grid: **Undo**, **Back**, **Show**.
- `undo` (⌘Z), `redo`, `view-back` (Shift+B).

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.
- Scripted models call the tools as real ones would; what a real model makes of their descriptions isn't proven here.

- **Read and place.** Run `verify prove "read where all stands and put it elsewhere: layout, place, line_up, tidy; and add what goes beside something"`. The places on the grid, and one step to take back.
- **Told of it.** Run `verify prove "is told that it can arrange it, and nobody else is"`. Only an operator's briefing says so.
- **By names.** Run `verify prove "is told what stands where and what lies over what, an agent in a cell with that"`. Run `verify prove "puts something on one side of another, and next to that where the place is taken"`. Run `verify prove "places many one after the other, each by where those before it went"`. Run `verify prove "lines them up in a row, a column or a grid, clear of what stands there"`. Run `verify prove "tidies a sector up as the person's own button does"`. Run `verify prove "is told why something can't be put there"`. Nothing lies over anything it wasn't told to.
- **Take it back.** Run `verify prove "says that it arranged something, which one takes back and does again as one's own"`. Run `verify prove "says so of what it arranged while nobody looked, once somebody does"`. Run `verify prove "is kept with where it all stood, and is one while the operator goes on"`. Run `verify prove "leaves alone what a person has moved since"`. Every card is where it was.
- **What people see.** Run `verify prove "knows what one sees, and shows something else in another sector, and one goes back"`. Run `verify prove "see what people look at, and are told when nobody does: views, show"`. Run `verify prove "shows a whole sector, and one of a cell where that is"`. The view on the page, and the same one again after **Back**.
- **Where it goes.** Run `verify prove "is of what it names where that stands, an agent in a cell there"`. Run `verify prove "has it in the middle, as close as asked"`.
- **Never in one's way.** Run `verify prove "only offers it to somebody who writes, whose words and caret stay"`. Run `verify prove "only offers it to somebody who has just done something else, or has a dialog open"`. The view stays, and the operator is told why.
- **Asked for.** Run `verify prove "moves the view of who asked it to, in its own card, without taking the caret"`. It goes there though they just wrote.

## Gotchas

- A page takes the person to be reading for 30 seconds after they touched the grid, but for 1.2 seconds where that was the card of the operator that asks. A test that wants the view moved presses that card and waits.
- `views` and `show` answer after 0.9 seconds: so long they wait for pages.
