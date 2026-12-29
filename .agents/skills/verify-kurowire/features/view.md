# Moving about the grid

Pan, zoom, fit, find, tidy, select, and go to whoever needs the person, all by mouse or keys.

## Sub-features

- `view-zoom` buttons, keys, wheel, 100%.
- `view-pan` hand, Space, map, wheel.
- `view-find` by name or role.
- `view-come` a sector one comes to, its agents well placed.
- `view-next` who waits for the person.
- `view-tidy` lay out again.
- `view-commands` everything in Pi's command menu.

## How to get to it (user POV)

- Bottom right: the map, tidy, collapse all, −, the number, +, Fit. `zoom-in` (`=`), `zoom-out` (`-`), `zoom-reset` (`0`), `fit` (Shift+1), `fit-selection` (Shift+2).
- `select` (`V`), `hand` (`H`), Space held, the wheel.
- `find-agent` (`/`), `next-waiting` (`.`), "N for you" at the top right.
- `tidy` (Shift+T), `select-all`, `clear` (Escape).
- A sector's row, `next-sector` (`]`), `previous-sector` (`[`), a line in Pi's sidebar, the finder, the page opened anew.
- ⌘K, then "Kurowire".
- An operator that shows something: [Operators arrange the grid](arranging.md).

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Zoom.** Run `verify prove "zooms by its buttons and by the keys, to the same steps"`. Run `verify prove "zooms by the wheel with a key held, at the cursor"`. Run `verify prove "zooms about the pointer, and fits clear of the controls"`. The number changes and comes back.
- **Move.** Run `verify prove "moves about by the map, the wheel and the hand"`. Run `verify prove "moves the grid on, whatever comes under the pointer"`. Run `verify prove "scrolls what is in a card, and stops at its end"`. Run `verify prove "moves the grid from a card where nothing scrolls that way"`. Run `verify prove "leaves a widget's button to the first press"`. Run `verify prove "takes the hand and the arrow by their keys"`. Run `verify prove "fits what is selected, and moves about while Space is held"`. The view moves, nothing gets selected.
- **Find.** Run `verify prove "finds an agent by its name"`. Run `verify prove "finds with the arrows, and by a press, and says when there is nobody"`. Its card is selected and in view.
- **Always somebody there.** Run `verify prove "always has a card in it, whatever became of the cards, and of the window"`. Run `verify prove "still shows somebody where the activity was opened meanwhile, and there is less room"`. 20,000 layouts, and the page.
- **Come to a sector.** Run `verify prove "shows who came to it while one was elsewhere"`. Run `verify prove "shows who came while one looked on, once one is back"`. Run `verify prove "shows the first who come to one that was empty, wherever they are put"`. Run `verify prove "shows them where they were moved to, and those that are left"`. Run `verify prove "leaves no one looking at an empty place"`. Run `verify prove "fits what it showed to a window of another size"`. Run `verify prove "is asked for from the sidebar while another page is open"`. Run `verify prove "shows the agents after the page is opened anew, wherever they went"`. Every card is whole on the page, none under a control.
- **Find what one had zoomed in on.** Run `verify prove "finds the card one had zoomed in on again, though others came, and after it was moved"`. Run `verify prove "keeps where one went a moment before one left it"`. Run `verify prove "goes with the card one looked at, and is none once that is gone or nothing was seen"`. Run `verify prove "of several stays while most of them are there, and doesn't go after the one in the middle"`. The same view, or the same card where it is now.
- **Keep a view of one's own.** Run `verify prove "keeps a view of one's own while everybody is in it, though somebody moved a little or the window did"`. Run `verify prove "one chose oneself is the same as long as all of it is in sight, though a card moved or the window is another"`. Run `verify prove "that was fitted to all is fitted to all there is then"`. As near as it was, everybody in sight.
- **Clear of the controls.** Run `verify prove "shows a card clear of the map in the corner"`. Run `verify prove "shows a card clear of the controls that lie over the grid"`. Run `verify prove "shows a card clear of the map, or its middle where the window is too small for it"`. Nothing lies over the card.
- **Who needs me.** Run `verify prove "goes round those that need the person with the full stop"`. Each in turn, then none. Run `verify prove "is seen, though its session's row says only later that there is one"`. Run `verify prove "leaves a newer one to be seen"`. What is on the screen is no longer waited for.
- **From afar.** Run `verify prove "says who is who from far away, and tidies up"`. Names stay readable.
- **Tidy.** Run `verify prove "tidies into columns from the operator, nothing overlapping"`. No card on another.
- **Command menu.** Run `verify prove "offers every command in Pi's command menu, and freezes from there"`. Every command is listed while the grid is shown.
- **On a phone, and in a narrow window.** Run `verify prove "has every control in reach where the grid is narrow"`. Merge, the dock and the zoom lie beside each other at 390, 760 and 1024 pixels.

## Gotchas

- A card can be on the screen and still not be seen: the dock, the map and the bars lie over the grid. Compare with their boxes, not with the window.
- The command menu's own field must not count as writing on the grid, or it lists none of the commands.
- Space is let go by a key up: a run that forgets it leaves the hand on.
