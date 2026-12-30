# What an agent names

A path in an agent's answer opens its file over the grid, as Pi shows it; so do folders, pictures, the steps of its work and its terminals. Closed again, the grid is as it was.

## Sub-features

- `shown-file` text and Markdown, from an answer.
- `shown-folder` and a file from it, in its place.
- `shown-picture` in Pi's own viewer.
- `shown-missing` said at the chip.
- `shown-steps` what it did and changed, and the file at a line of that.
- `shown-terminal` Escape is its program's.
- `shown-made` a document or a widget an agent made and showed.
- `shown-close` Escape, the cross, a press beside it.

## How to get to it (user POV)

- A path's chip in an answer: on a card, in a cell's reader, in an agent opened large, where Pi shows it beside the conversation.
- The line of steps above an answer; a line number of a change in them.
- A terminal's line in a conversation.
- "Look first" in a question.

## Driving it with verify

Preconditions:

- `verify doctor` is good. The test puts its own files into the project.

- **A file, and back.** Run `verify prove "opens as Pi shows it over the grid, which is as it was once it is closed by Escape"`. Run `verify prove "closes by its cross, and by a press beside it"`. The view, what is selected and the draft are the same, and the chip has the focus.
- **A folder.** Run `verify prove "opens a folder, and a file from it in its place"`. One window all the while.
- **A picture.** Run `verify prove "shows a picture large"`. It is over 1000 pixels wide.
- **No such file.** Run `verify prove "says at the chip where there is no such file"`. Nothing else opens.
- **Large.** Run `verify prove "opens from an agent that is large beside its conversation, as in its session"`. No window: it is beside the conversation.
- **In a cell.** Run `verify prove "opens from what is read in a cell"`. The reader is still open after it.
- **A question.** Run `verify prove "opens from what a question says to look at first"`. The file is there.
- **Steps and changes.** Run `verify prove "shows its steps, what it changed, and that file at its line"`. The line is marked and in sight.
- **A terminal.** Run `verify prove "leaves Escape to a terminal that has the keys"`. The program got the key, and the window stays.
- **What an agent made.** Run `verify prove "opens a document an agent made, once one presses its card and not by itself"`. Run `verify prove "goes back to a widget's earlier version, in the same window"`. Run `verify prove "opens another terminal beside the first, in the same window"`. Nothing comes over the grid unasked, and there is one window all the while.
- **In each theme.** Run `verify themes`: `<theme>-file.png`.

## Gotchas

- Pi draws a path's chip anew once it was pressed for the first time: what held the focus is gone from the page then.
- A picture isn't in the window: Pi has a viewer of its own for it. It fades in.
- A step unfolds for a moment: what is pressed in it meanwhile is missed.
- A line after a path (`docs/plan.md:12`) isn't gone to, in Pi's sessions either.
