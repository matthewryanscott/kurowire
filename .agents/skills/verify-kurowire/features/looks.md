# Themes, faces, and who may only look

The grid looks as Pi does, light or dark, or wears a theme. Every agent has a face, Kuro, that shows how it does. A person who may only look sees all and changes nothing.

## Sub-features

- `kuro-face` how an agent does, by its face: on a card, in a cell, from afar, in the finder.
- `kuro-waits` Kuro on an empty grid: looks at the pointer and at what one writes, and sleeps.
- `ring` the ring beside "Running" turns around its middle.
- `maker` whose model an agent runs on, by a mark beside its name.
- `themes` chosen from small pieces of grid, on, off, kept.
- `themes-all` in all of Pi: its sidebar, inbox, settings and sessions.
- `themes-sound` each has every colour, and letters one can read.
- `themes-worn` every part has its colours, corners, shadows and letters from the theme or from Pi, on a phone too.
- `theme-roles` operators told apart by a tag and a tint.
- `viewer` sees, moves about, collapses for itself.
- `grids` two grids at once.

## How to get to it (user POV)

- Settings, "Look". "Theme…" in the dock's ⋯ and in Pi's command menu (`theme`) opens it. It is this browser's own.
- `neon` (Shift+N), named so before there were others: Pi's own look, and back to the theme there was.
- "All of Pi" or "Only the grid" in Settings, "Look", once a theme is on; "As Pi is", "Light" or "Dark" for one that has both.
- Pi's own appearance for light and dark.
- A project shared with somebody as a viewer.
- Kuro is on every card, in a cell's rows, in `find` (`/`) and on an empty grid.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Faces.** Run `verify prove "says by its look how each agent does"`. Awake before it was asked anything, at work, waiting, calling for the person, hurt, glad, asleep. Run `verify prove "has a look of its own for each thing an agent does"`. Run `verify prove "opens its eyes while the card of one that sleeps is pointed at"`. Run `verify prove "stands by each name one can go to, too"`. No two states look the same.
- **Kuro on an empty grid.** Run `verify prove "waits on an empty grid: it looks at the pointer and at what one writes, and sleeps when left alone"`. Its eyes go where they should.
- **The ring.** Run `verify prove "has the ring of one at work whole pixels wide, near and far, so that it turns without a wobble"`. Its size has no fraction: WebKit turns another around a point beside its middle.
- **Whose model.** Run `verify prove "has the mark of who makes its model beside the name, and none where nobody knows; from afar the model by its name"`. Run `verify prove "know who makes a model by its id, whatever it comes through"`. The mark is there from afar and in a cell.
- **A theme.** Run `verify prove "are chosen from a piece of grid in each, shown at once in all of Pi, on the grid alone if one says so"`. Run `verify prove "wears the neon theme when asked, and takes it off"`. The page's colours change, and back.
- **How one chooses.** Run `verify prove "are chosen by the arrows, and named and described to a screen reader"`. Run `verify prove "are opened from the dock's menu and from Pi's command menu"`. Run `verify prove "have room for a dozen, side by side in even rows"`. One of them is on, and has the focus.
- **By day and by night.** Run `verify prove "are light or dark as Pi is where they have a day and a night, or held at one"`. It follows Pi, and Pi's own setting is over the device's.
- **In all of Pi.** Run `verify prove "are there from a page's first frame, on one without a grid too, a session on softer ground"`. Run `verify prove "leave nothing on the page once they are off, and Pi's own light or dark as Pi has it"`. The page's root has the colours, and none of it once it is off.
- **What was chosen before there were themes.** Run `verify prove "take over what was chosen while there was one switch, from the first frame on"`. Neon is on where it was.
- **Each theme.** Run `verify prove "fill every colour, corner and shadow Pi has"`. Run `verify prove "give what the parts read and nothing else, and no part names one"`. Run `verify prove "say all of it under the root's mark, so that nothing is left without it"`. Run `verify prove "have an id, a name and a line of their own"`. `test/themes.test.ts` also says of each theme which letters can't be read on which ground.
- **Each part.** Run `verify prove "is the theme's or Pi's: no part has a colour, a corner, a shadow or letters of its own"`. What may have one is named in `test/worn.test.ts`, with why. `test/phone-colours.test.ts` says of each look what can't be read where a phone's parts mix the ground themselves.
- **Drawn.** `verify themes` draws the same grid in Pi's own look and in every theme, those in the making too, on a desk and on a phone, and lays each one's pictures side by side; `verify themes [desk | phone] <id>` in one. `verify themes loud` puts on a made-up one, and lists what no theme reaches.
- **What this browser kept.** Run `verify prove "keeps what this browser remembered under the plugin's former name"`. The theme is as it was before 0.11.
- **Roles.** Run `verify prove "says its role in a tag beside its name, open and collapsed"`. Run `verify prove "tints the field one writes in as its card, and its icon in the sidebar too"`. The same tint in each place.
- **Viewer.** Run `verify prove "sees the grid, and is offered nothing that would change it"`. Run `verify prove "collapses a card for itself alone"`. Run `verify prove "moves about, and opens an agent large"`. Run `verify prove "folds the same"`. No control that would be refused.
- **Two grids.** Run `verify prove "acts on the grid that is shown, with another behind it"`. The other stays as it was.

## Gotchas

- A theme is a file in `themes/`; `themes/sheet.ts` makes its stylesheet. The page keeps that in this browser, and a script in the next page's head (`look-head.ts`) puts it on before the first frame: right after an update that is for a moment the look of the version before.
- Colours can't be asserted for taste: open the pictures in the proof, in light, dark and neon, and look.
- The tests run in Chromium. Pi's Mac app is WebKit: `verify webkit` does the main things there.
