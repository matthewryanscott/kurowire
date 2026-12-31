# On a phone

Below Pi's phone width the grid is a map, and a card is a place one steps into: over the whole screen, with its neighbours a swipe away. Its names stand in Pi's own bar, and what one presses is in one line at the foot.

## Sub-features

- `phone-map` the sector as a map, three cards beside each other; one finger moves it, two zoom it.
- `phone-in-hand` a card held and laid on another one goes into it.
- `phone-inside` a tap opens a card over the whole screen; back is a button, the phone's own gesture, and the address.
- `phone-swipe` the next card, in the grid's order: agents, then notes.
- `phone-write` the box over the keyboard; what one had begun to write stays with whom it was for.
- `phone-sizes` what a card says by how wide it is on the screen, and how large its letters, its corner and its rows are.
- `phone-hints` what the fingers can do, shown the first time and never again: Pi keeps that for each person.

## How to get to it (user POV)

- Pi in a phone's browser, upright or turned, by itself or inside Radius's page, or any window narrower than 768 pixels.
- A tap on a card, `3 for you` in the line at the foot, an agent's row in Pi's sidebar.
- An address with a card in it, opened anew.

## Driving it with verify

Preconditions:

- `verify doctor` is good. The page is a phone's, 390 pixels wide, and its fingers are the browser's own input.

- **Look at the map.** Run `verify prove "shows the sector as a map, with its name in Pi's bar and one line for the thumb"`. Run `verify prove "moves the map by one finger, and opens nothing by that"`. No sectors at the side, no second bar.
- **Fingers on the map.** Run `verify prove "zooms by two fingers about what is between them, and goes near by two taps where nothing is"`. Run `verify prove "lifts a card that is held, and asks what to do with one let go where it was"`. Run `verify prove "picks several by tapping them, and puts two notes on one card"`. Held, a card comes along; let go where it was, its sheet comes.
- **One card on another.** Run `verify prove "makes one of two notes by laying one on the other, says so over that, and takes it back"`. Run `verify prove "gives a note to a cell by laying it there, and it stays where it stood"`. The finger is at the card's corner: what counts is the card's middle. The words stand over the lower card, and the line at the foot is gone meanwhile.
- **Step in and out.** Run `verify prove "steps into a card by a tap, says so in the address, and is there again once the page is loaded anew"`. Run `verify prove "goes back to the map by the phone's own way, wherever one swiped"`. Run `verify prove "goes one card further by a swipe, however long the finger rests on the way"`. The address names the card, and back leads to the map.
- **Go to somebody by the list.** Run `verify prove "goes to whom one picks in the list, however far away, and back to the map from there"`. The one that was picked is still named in the bar once the sheet's own step in the history is over.
- **Cells and notes.** Run `verify prove "opens a cell with who is in it, and a note with its button where the thumb is"`. Run `verify prove "reads a note in its group, and comes back to the list first, then to the map"`. Run `verify prove "writes in a note, with Done over the keyboard"`.
- **The next one is ready.** Run `verify prove "has all of the next talk in its place before one is there: as the finger is lifted nothing moves down"`.
- **Write and swipe.** Run `verify prove "writes to who is inside, and goes on with it after a look at the next"`. The draft is there again, and the agent gets it.
- **The keyboard.** Run `verify prove "has the box stand clear of a keyboard, and at the foot again once that is gone"`. The page gets lower in many steps, as a phone tells it; the box rests over the end of it. Run `verify prove "leaves the page to a phone that has it come up by itself, and puts back what that scrolls too far"`: that is Safari, in a page of its own.
- **Nobody yet.** Run `verify prove "has the box at the foot where nobody is yet, and the way to all the rest in the bar"`. No line for the thumb: the box is in its place.
- **Gone meanwhile.** Run `verify prove "says what became of the one somebody else takes off the grid while one is with it"`. One is on the map, and told why.
- **Turned.** Run `verify prove "is the same turned on its side, with its names in a line of its own"`. The desktop's form never comes on a phone, and whom one is with stays.
- **Sizes and places.** Run `verify prove "has three cards beside each other, or one as wide as the screen"`. Run `verify prove "shows really all of it, however many there are"`. Run `verify prove "begins with a card in sight, and no more bare ground beside the cards than there has to be"`. Run `verify prove "gives way a little past its smallest and its largest size"`. Run `verify prove "comes back from past its end, and to a card in the middle where one reads"`. Run `verify prove "finds the card nearest to a tap"`. Run `verify prove "goes by that alone on a phone, however large it is on the grid, and is less with larger letters"`. Run `verify prove "is the card in the address, or the map"`. These are pure: no page.
- **A tap on what a card holds.** Run `verify prove "opens the note whose row one taps in a group, all of them by its name, and those from a row too low for a finger"`. Run `verify prove "is as even with letters half as large again, and says less then"`. Run `verify prove "fades in what is new at a step, and not its head; at once for who wants less motion"`. What a card says by how large it is, is under [Moving about the grid](view.md): phone and desk have one table.
- **The first time.** Run `verify prove "shows one finger for a swipe, though the two of the hint before were broken off, and none of it again"`. One light goes along with the page; once one has swiped oneself it never comes again. Run `verify prove "shows none a second time once the browser has forgotten all, also not one that a touch broke off"`: a phone's browser forgets what a page inside another one keeps as soon as it is quit.

## Gotchas

- A tablet has the desktop's form, with fingers: that is [By touch](touch.md), and its tests open a page 1180 pixels wide.
- The keyboard of a phone can't be made here, only a page that gets lower as by one. What a phone does with the caret as one box takes the place of another, only a phone tells.
- The page grows for 300 ms as it opens: what is pressed before that isn't where it will be.
