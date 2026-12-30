# Kurowire on the phone

The design, for whoever builds it. How it feels is in the trial, how it looks in the pictures. What counts is here.

**In a sentence: the grid is a map, and a card is a place one steps into.** On the map one sees who is where and who needs one.
Inside there is one conversation, and one writes.

**The case that counts is Pi inside Radius's page**, in a phone's browser: that is how it is opened. On the maintainer's iPhone (Brave, iOS
27.3.1) 440 × 735 are left there of a screen of 440 × 956; on a smaller one it is about 390 × 662. A page of its own is the other
case. Where the two differ, it says so.

The maintainer has held the trial in his hand on 30 December 2026: "Yes, build it like this." On the same day he has tried the real one, as
Suri has built it, on his iPhone: "All good", the box, the swipe and the gesture back.

## Principles

1. **One bar, never two.** A bar is there anyway, Pi's or Radius's, so our names stand in it, and only while a grid is shown.
2. **The thumb's line.** What one presses stands at the foot, in one line: who needs you, everything else, something new.
3. **In, next door, out.** A tap, a swipe, back. The same three everywhere, and no fourth to learn.
4. **Who writes has the screen.** Keyboard up: the conversation and the box, nothing else. The box rises with the keyboard, not after
   it.
5. **One foot.** The box one writes in, or the button that answers. Never both.
6. **As wide as the phone.** All the rest comes up from below, in Pi's own sheets. No card in a card.
7. **What moves, the phone moves.** One transform, or the browser's own scroller. Nothing is rendered while a finger is on the glass.
8. **Readable in the sun.** Letters keep their size however far out one is. A state is a sign, a word and a colour, never a colour alone.
   No coloured lines at the edge of anything: a tinted ground is enough.

## The map of screens

```
                          ┌──────────── swipe ───────────┐
   Sectors ──┐            │                              │
             ├── name ── MAP ── tap ──▶ INSIDE ◀──▶ the next one: agents, then notes
   Who is ───┘            │   ◀─ back ──  │
   here                   │               ├── name ──▶ Who is here, with a search
                          │               ├── plan ──▶ All its steps
      3 for you ──────────┼── straight ──▶├── ⋮ ─────▶ Role, uplinks, move, its session, stop
      + ──▶ New: agent, note, cell, other │
      ⋯ ──▶ Map · All of it · Tidy up · What runs · Activity · Pick several · Daemons · Settings
   hold a card ──▶ lift it and move it, lay it on another one, or let go for what one can do with it
```

Everything with a ──▶ to words is a sheet. Nothing is further than two taps from the map, and what one needs every time is one.

## In numbers

CSS pixels at 390 × 844, with the usual letters. What is made of letters is in rem and grows with them.

### The bar

| Where | What stands where |
| --- | --- |
| **Inside Radius's page** | its bar, 48 high: Pi's sidebar 32, Radius's switch between machines 60, **194 px that are free**, Pi's menu 32, Radius 32. In what is free: back 36, the name, ⋮ 36, 2 between them. 118 px for the name at 390, 103 at 375, 88 at 360 |
| A page of its own | Pi's bar, 52 high. ☰ 48, back 40, the name, ⋮ 40, the account 44, 4 between them. 198 px for the name, 168 at 360, 128 at 320 |
| No room | where less than 10rem are free for the three: narrower than 356, or letters from 121 % on at 390. Then a line of ours below, 44 high, and on the map the sector's name lies on the ground, 8 from the top, 40 high |
| Turned | Pi's desktop form: its sidebar takes 304, its bar is a row of 40 without a place for a name. So a line of ours. It goes while the keyboard is up, and the box says whom one writes to |

The name is 17 px on a line of 20, how it does 12 on 16. What it waits on or why it failed, else its state and role.

**How the names get there.** One contribution, all of it `v1`, decided on 30 December 2026:

```tsx
self.contribute(Components, [componentOf(TitleBarView, PhoneBar, { replaces: true })]);

function PhoneBar(model: TitleBarViewProps) {
	const { BuiltIn } = model;
	const isOnGrid = useOnGrid();
	return <BuiltIn {...model} title={isOnGrid && model.form === "phone" ? <Head /> : model.title} />;
}
```

It stands in for the bar of all of Pi, so whatever isn't ours goes through as it came. `Head` is `flex: 1 1 0; align-self: stretch`,
so it takes exactly the room that is left, also when Pi shows a cloud or a hint beside the account. In Radius's bar Pi leaves its own
title out, but not what is handed in as `title`.

Tried on Pi's real page: as a page of its own at 390 and 320 wide, with letters of 100, 135 and 200 %; and in a frame, in a copy of
Radius's page that speaks Pi's host bridge, at 390, 360 and 320. In the middle of the bar, nothing folded away, everything can be
pressed. What doesn't work, so that nobody tries it again:

- `TitleBarItem` in the grid's view renders nothing: Coding shows that view as a hosted one.
- Three `TitleBarItem`s from a hold need a fixed width for the name, and that is wrong as soon as Pi shows one more sign.
- Through `CodingScreenTitle` two lines sit 5.5 px too low, because Pi's heading has one line. In Radius's bar they aren't there.

### The map

| | |
| --- | --- |
| Sizes | **Three abreast** (0.26: a card is 108 wide), where one begins. **Reading** (0.89: a card fills the width, 8 at each side). **All of it**, by the ⋯ or two fingers: really all, with three hundred a card is 15 wide then |
| One begins | three abreast, with who needs you in sight, else the operator. Fewer cards are shown larger |
| One finger | moves it after 8 px. It rolls on and loses 0.35 % of its speed in a millisecond. A third of a screen past its last card it follows a third of the way, and comes back in 260 ms |
| Two fingers | zoom about what is between them, and move it at once. Lift one, and the other goes on moving |
| Two taps on bare ground | from three abreast to reading and back, 300 ms. Tapped and slid: one thumb zooms, 130 px for twice the size |
| A tap on a card | under 8 px and 420 ms. It opens at once: no waiting for a second one. The card gives way after 60 ms (0.965). **Under 46 wide no finger hits one: there a tap goes near**, three abreast around it, and the next one opens |
| Holding | 420 ms: the card lifts (1.06, its shadow 12/40, set once). Moved, it is moved (more below). Let go, its menu comes. On bare ground: something new, there |
| At reading size | it comes to rest with a card in the middle, if one is within 90 px of it |

### A card in the hand

Held for 420 ms a card is in the hand. Laid on another one it can become one with that, by the same rules and in the same words as on
the desk (`grid/joining.ts`, 0.17.1). What a finger changes about it:

| | |
| --- | --- |
| **What counts** | is **how the cards lie, not where the finger is**. The finger hides what is under it, so one aims with the card: it is laid on whatever its middle is on, else on what it covers most of, from **40 %** of the smaller one on. On the desk the pointer counts in place of the middle. So hand it a point that is off by as much as the card's middle is off the finger, from the press on, and all the rest stays as it is |
| **When** | **at once**, without resting anywhere, and no longer once it is moved on. Letting go is what counts |
| **What one sees** | the other one comes up to 1.1 with a ring of 2 in the accent colour and a halo of 12 of it at 26 %. The one in the hand gets small, 0.6. 140 ms. So it looks as it is: this goes in there |
| **What it says** | "Group with Roadmap", "Put into Research", "Join Harbour watch"; for an operator "Lead …", for a note over a cell "Give to …". In a pill as a message has, 24 **over** the other card, where no finger is; 8 from the screen's edges at the least. A screen reader hears it, too (`output`) |
| **Let go** | it goes into the other one, 170 ms, and that settles, 260 ms. What only gets an uplink by it (an operator, a note on a cell) glides back to where it stood. Then a message says it, **with Undo**, 44 high, for some seven seconds: a finger slips |
| **Near the edge** | within **44 px** the map goes along under it, the faster the nearer, up to 0.6 px in a millisecond, and gently at first (400 ms). Only as far as there are cards, and a third of a screen more. What it is meant for is out of sight more often than not |
| **The thumb's line** | fades while something is in the hand, and so does the sector's name where it lies on the map: all of the map can be let go on. It stays in its place: a message that comes right after stands over it |
| Another finger | puts it back where it was |

**The way without dragging:** *Add to a group…* in a note's menu, *Take out of the group* in that of one in a group, *Ungroup* in a
group's ("Each note on a card of its own"); or pick several in the ⋯, and *Group them*.

### What a card shows

It goes by how wide the card is **on the screen**, not by the zoom, and by what it may cost there. The costs are Kei's (`REPORT.md` of
the sector "Fast with hundreds", parts 2 and 7: the iPhone's engine, 300 agents and 100 notes).

| Width | It shows | Elements | At once |
| --- | --- | ---: | ---: |
| under 46: **mark** | its colour and an edge. **Who needs you and who failed is filled**, all others aren't: that is seen without telling colours apart. It has the colour of its face's eyes, `--kurowire-calls` and `--kurowire-hurt`, by day too: the warning colour for letters is brown there, and calls nobody. No face, no letters | 1 | all |
| 46 to 90: **name** | at its upper edge face and sign, both 13 high, below them the name, 11. A long one ends softly, without dots: those take the place of two letters. Lower than 44: name and sign in one line, no face. Letters keep their size on the phone, so a name can be read here | 12 | 60 |
| 90 to 260: **glance** | face, sign, name 13, role 11, what it does in two lines of 11, the plan's bar. Lower than 100: no role, one line. Lower than 68: neither | 15 | 25 |
| from 260: **end** | its head (face, name, role, how it does), its plan in one line, the last words of the conversation as still text. Who asks says what about, at the foot | 100 | 4 |
| opened | the same end as a page, with Pi's own box from the first picture on. Then **alive**: Pi's whole conversation | 3,500 | 1 |

- **An end on the map doesn't scroll, has no field and no buttons.** One finger is the map's, and a tap opens. So the height of the card
  is enough there. As a page, while one swipes or opens, it is one screen high: up to 700.
- Larger letters count as a smaller card.
- **No card is collapsed on the phone.** What it shows goes by its width, so there is nothing to collapse, and the switch isn't
  offered. `collapsed.ts` keeps that for each device; what a phone has kept from before isn't asked.
- What is on a card is decided from places alone, in `stores/sight.ts` (Kei, for the desktop's grid). The phone takes the same.
- The map in the ⋯ is one drawing, not an element for each card. What one sees now is framed on it, and the frame is always whole:
  what stands out over the drawing is cut to it, or two coloured lines are left.

**While it moves**

- Cards are laid out as large as they are shown, not at the grid's size and then made smaller: from afar a layer of that size has
  fifteen times the pixels of the screen. A move is a shift of one layer. Two fingers stretch it, letters and all, and nothing else
  happens. 110 ms after it rests it is laid out anew, and sharp.
- Nothing is ever set on what holds the cards while a finger is down: no attribute, no variable. All of them would be looked at again.
- What comes near is there one screen ahead, as an empty box in its colours, so there are no holes. What is in it comes when the map
  rests, or goes slower than 0.45 px in a millisecond: three cards in every second picture, from the middle outwards.
- Only place, size as a whole and transparency change over time. No cut, no height, no shadow, and no blur anywhere.
- By themselves move: the ring of who runs, in eight steps a second and all on one beat; and the face of who calls. On marks and names
  nothing does. A face that could move is a layer of its own even while it doesn't (`will-change` in `kuro.module.css`), so where it
  stands still that goes, too.
- Kuro stays as he is, five elements. As one picture he would save 1 ms of 16.7 while names come in, and lose the theme's colours
  (Kei).

### The thumb's line

12 from the edges and above the safe area, 48 high.

| | |
| --- | --- |
| **3 for you** | on the left, only while somebody needs you: who asks, who failed, and whose answer one hasn't seen. On the whole grid, this sector first. A press goes inside the first of them |
| **Next: Rafa failed ›** | over the box, once one has begun that way and this one is done. So one goes round, from one to the next |
| **⋯** and **+** | on the right, 52 wide each, one piece |
| While one picks several | the whole line is that: how many, and what can be done with them |

### Inside

| | |
| --- | --- |
| Opening | the page itself begins as small as fits into its card, in the middle of it, and grows to the whole screen: 300 ms, `cubic-bezier(0.25, 1, 0.5, 1)` (`movement.navigation`). It comes in over the card in the first 50 ms. One transform and nothing that is cut |
| What grows | is the end, still, with its box. **The box is real from the first picture on**: Pi's bare `Composer` with the conversation's own draft, which doesn't start the agent (Kei). Only what one sends does, and then Pi's whole view takes the place of both, at the same words. No spinner |
| **After Send** | the keyboard goes down, and the answer has the screen. That is Pi's own way, with every Send (`transcript/composer.tsx`), and the maintainer has found it good on his iPhone. So nothing has to hand the caret from the still box to Pi's. The box of a cell and that of an empty sector are ours: they do the same |
| The keyboard | comes with the first tap on the box, never with the one that opens |
| Going back | the same the other way in 280 ms. In the last 100 the card shows through. The map was moved there before, if one had swiped on, and the bar is the map's from the start |
| Pulled down by the name | the page follows at 0.7 and gets a little smaller. Past 90 px, or thrown, it goes |
| Two fingers that close on it | leave it, too, once they are at 0.72 of what they were |
| The plan | a line of 36: the step, "3 of 5", and the bar at its foot. A press opens all of it. No plan, no line |
| The conversation | 14 at each side, 14 between two messages, at most 720 wide. **390 × 513 inside Radius's page, where today's opened card leaves 286 × 316** |
| The box | 10 at each side. Elanor's composer in one row, 48 high. Five lines at most, then it scrolls |

### The keyboard

What the maintainer's iPhone did on 30 December 2026, inside Radius's page:

| | |
| --- | --- |
| It tells | the page in the frame gets lower, in some twenty steps over half a second: 735 → 479. That is Brave: since its version 1.96 it counts the keyboard to what covers its page. **Safari tells a page in a frame nothing**, and moves the whole page up instead, until the field stands over its own little address pill: seen on a simulated iPhone, the box is all in sight there, the bar with the name isn't. In a page of its own it tells it at once |
| It doesn't tell | that Brave, with its address bar at the bottom, folds that to a thin line and floats it over the page, right above the keyboard. It is one line of the phone's small letters high, about 15, and counted nowhere. It covered the box, which stood 6 over the keyboard |

With the air below the maintainer has said at 13:31 that he sees all of the box, and that he sees Brave's line, too: 22 px on his phone. So this is
how it goes, there and in a page of its own:

| | |
| --- | --- |
| **Air** | whatever stands on the keyboard keeps clear of it by **8, and by one line of `font: -apple-system-caption1`**: the box, an answer's buttons, a note's tools, the button of a sheet. So it grows with the letters the person has in his phone. Its height is asked once, of a hidden element. Where nobody knows that font it is a usual line |
| Rising | box and conversation rise together, 250 ms, `cubic-bezier(0.38, 0.7, 0.125, 1)`, by one transform: as high as the keyboard was last time, kept by the screen's width, and by the air. The page is laid out once, at the end |
| **What is told on the way** | **is waited out**, until nothing new came for 120 ms. Only where it ends counts, and a difference rides on in another 250 ms. Laid out for each step, the box dips 58 to 79 behind the keyboard and comes up again: the first trial did that |
| The first time | nothing is known yet, and the tap is left to the phone. Then the steps are followed as they come, without a movement of ours |
| None comes | within 900 ms, and none is expected any more until one is seen |
| **Who moves the page himself is left to it** | Safari on an iPhone (27.3), in a page of its own: 150 ms after the tap that is as low as it has to be, at once, and comes up with the keyboard, the box on top. Nothing is moved by us then: no rise, no fixed height, the tap isn't taken. How it is known: it **scrolls the document all the same**, by as much as its own bar over the keyboard is high (98), and `visualViewport` is wrong from then on. That is put back at once, `scrollTo(0, 0)`, where the layout is lower by more than 150, and kept in place of a height (`-1`) |
| **It may go and leave the caret** | Android's way back closes it, and the field keeps its caret. So what counts is the height, not the caret: once a keyboard was seen and is gone, the box goes to the foot. A tap brings it back without a word of the caret |
| **Only who writes has one** | A page that gets lower while no field has the caret has no keyboard. Brave tells a tab that it loads behind another one of the whole screen first (956), and of what is left once it is shown (735) |
| The first tap | is ours otherwise: `preventDefault` in `touchend`, then `focus({ preventScroll: true })`. Else the phone pushes the page up to the field |
| The plan's line | is gone while one writes. The name stays |
| Where nothing is told | (Safari, in a frame) the box of a conversation is left to the phone: it moves the whole page up until its foot stands on the keyboard. What has its button at the foot keeps to the upper half, once no word has come for 350 ms |
| No field | gets the keyboard by itself, neither a page nor a sheet. It comes with a tap |

**Everywhere:** the conversation stands on its end (`column-reverse`), so the keyboard, the box growing and earlier messages move
nothing one reads. And letters in a field are never under 16 px, or the phone zooms into it.

### The swipe

| | |
| --- | --- |
| Order | the grid's: by rows, each from the left. A cell, then who is in it. Then notes and groups |
| By | the browser: pages in a scroller, `scroll-snap-type: x mandatory`, `scroll-snap-stop: always`, 14 between two |
| Alive | the one that has rested for a quarter of a second. The two beside it are ends, still. One more at each side is an empty page, all others aren't there |
| The names | lie side by side in the bar, each as wide as its place, and go along with the finger |
| Code and tables | scroll first, and at their end the page goes on. So no `overscroll-behavior-x` on them |
| With the keyboard up | it goes down after 24 px. What one wrote stays with whom it was for |

**It has to be a scroller.** Pi's sidebar opens by a swipe to the right anywhere on the page, but for what still scrolls that way
and for `touch-action: none` (`coding/drawer-swipe.ts`). A swipe made by hand would open the sidebar. On the first page it does, and
that is right: there is nobody further left. The pager puts itself in place again only when its **width** changes: when the keyboard
goes, a finger may be at it.

### What an agent asks

At the end of what it said, as today. Each answer as wide as the screen and 52 high, 8 apart, the mark on the right where the thumb
is. The question stays at the top while one is at its answers. Skip, "All as suggested" and Send stand in the box's place. Scrolled
away from the question, the box is there again.

### Sheets

Drawn once, in the trial; built by Nilo with one frame of our own from Elanor's drawer and Pi's `useSheet`, so that all of them are
alike. Where Pi's own parts and this differ, this counts.

| | |
| --- | --- |
| A form, a list, settings | over the whole screen, title left, Close right. What it is for is one button at the foot, 48 high and as wide as the screen, over the keyboard. **Inside Radius's page it begins under the bar**: Radius's own buttons lie over the frame, and would lie on "Close" |
| What one can do with something | as high as its rows, a handle, who it is about |
| Rows | one kind for all: 56 high, 16 at each side, an icon of 22, two lines, no lines between them. **One press on each**, and at most one thing at its right, a switch or a mark: no thumb hits three small signs beside each other |
| Order | what one does most is first. What ends or removes is last, in red. What there is nothing of has no row |
| Over each other | they go one by one: the phone's back closes the upper one alone |
| Fields | keep their label over them, in sight (`scroll-margin-block: 40px 14px`), never only as grey words in them. None gets the keyboard by itself |
| Role | a quiet line with a pencil. A press opens it in its place, five lines high |
| Uplinks | a list with round ticks of 24 at the right, linked ones first. The order stays while it is open |
| Remove | asks once. "Keep the session" is a switch in that question |
| Frozen | the snowflake and "Frozen" as second line under the sector's name. *Unfreeze* is first in the ⋯ |
| A message, a hint | stands 8 over what is at the foot, however high that is: a box grows to five lines, and with large letters |
| Settings | a list of the five parts, then one of them with a way back. Never tabs that run off the side |
| New | keeps what one wrote, and the role, until it is sent |

### The first time: three hints

A finger of light does it, and the map or the page goes along. Three and no more, each once, where it is of use:

| | When | What one sees | Words |
| --- | --- | --- | --- |
| **move** | on the map, after 900 ms in which nobody touched it | one finger comes down at 64 % / 56 % and goes 84 to the left and 52 up, and the map with it; it leaves, and the map comes back. Then two fingers part around the middle, from 34 to 78 each, and the map grows by 42 % and comes back | One finger moves, two zoom |
| **swipe** | inside, 1600 ms after one came in, if there is a next one | a finger goes 112 to the left, and the page and the names with it: one sees the edge of the next one. It comes back | Swipe: Okoro is next |
| **hold** | on the map, once one has been inside and comes back | a finger rests on the card next to the middle and fills in 420 ms; the card comes off the ground, goes up by 34 and is put back | Hold a card to lift it |

- **The finger**: 46, a ring of 2 in the accent colour, filled with 26 % of it. It comes in 180 ms from 1.4 of its size, and leaves in
  200. What it does takes 750 to 800, slow at both ends; the way back 400. Twice, then it is over.
- **The words**: one line in a pill, 72 over the foot, where a message stands, too.
- **It is in nobody's way.** Nothing of it can be touched. Any touch ends it and is the map's or the page's at once: a tap on a card opens
  that card. It never comes while a sheet is open, while one writes or picks.
- **It never comes back.** Once it has appeared it counts as seen, broken off by a touch or not, and who does it by himself before
  never sees it. Pi keeps that for the person, not only the device: what a page inside Radius's page keeps on an iPhone is gone once
  the browser is quit. (The first trial had it come again after every touch: The maintainer got one three times in three seconds,
  while he was moving the map.)
- **Less motion**: the finger and the words stand still for five seconds.
- **A screen reader** hears the words, and the other way there is: each card is a button; the name at the top has all of them; holding
  also says what one can do with a card.
- Only place, size and transparency change (one transform for each finger, the map's own for the map).

### Notes, groups, cells

A note is read over the whole screen, on paper of its tint. Its boxes can't be ticked while reading: Pi shows the tick and doesn't keep it, and that would be a lie. Once it is kept
they can, on the desk as well (0.18.1). **Write** stands where the thumb
is. Then the text has the screen, and over the keyboard lie four signs (heading, bold, list, box to tick) and Done. A group is a
page with its notes in a list. A cell is one too: what it is for, who is in it, and a box to give all of them something to do.

### In every theme

the maintainer, 30 December 2026: every new part can be themed, and wears each theme as if it had been drawn for it. Looked at in all seven (Pi
dark and light, Neon, Deep Field by night and by day, Flight Plan) and in a loud made-up one in which all that a theme can set is
something else: **what keeps its old look there has a fixed value.**

- **Nothing stands by itself:** no colour, no corner, no shadow, no letters. Corners are `--kurowire-round-card` or `-part`, shadows
  `--kurowire-lift` or `-lift-high` (a soft black one is dirt on Flight Plan's paper), small headings the theme's own, and how close letters
  stand is `--kurowire-tracking`, in Pi's bar and in the sheets, too.
- **A note's page is of the same paper as its card**, with the note's tint. Mixed `in oklab`: amber over Neon's navy is a dead grey in
  `srgb`.
- **Who calls and who failed** are bright in every theme, but in its own amber and its own red: Neon's pink beside Flight Plan's magenta
  is a stranger.
- **What a theme has a quiet colour for** (picked, done) needs no mixture of ours where letters stand on it: those two are tested
  against each other.
- **Not on the phone, on purpose:** what glows or breathes on the desk. From afar a card has no drawn-over corners; as wide as the screen
  it may have them.

### Nobody here yet

Kuro, one question, and the same box in the same place as everywhere. Over it the protocols, to the side. The desk's own page for it,
in one column, does as well, and that is what is built: the question, the box, and the protocols below it. The box is in sight over a
keyboard there.

## Turned, large, one-handed, still, read out

- **Turned.** Pi draws its desktop form from 768 px on, and a phone on its side is wider. Ours goes by the screen, too: the phone's
  form below 768 wide, or on a screen whose **short side is under 480**, with a finger. Not by how low the page is: on a tablet that
  gets as low once its keyboard is up, and the form would change while one writes. Beside Pi's sidebar 540 × 350 are left; the names
  have a line of ours there.
- **Large letters.** All of it is in rem, and Pi's bar grows along. At 200 % nothing is cut but by its own dots.
- **One hand.** What one needs each time is in the lower third. What is at the top has a second way: for back the phone's own swipe
  from the edge, two fingers, or pulling the page down.
- **Less motion.** Opening is a fade of 120 ms, closing at once. The finger still moves what it holds.
- **A screen reader.** The map is a list of buttons in the order of the swipe: "Tomas, Backend engineer, Running: Runs all tests,
  step 4 of 5". Pages beside the open one are `inert`. The bar names who is open. Not tried with VoiceOver yet.
- **Tablets** keep the desktop, with fingers.

## What the phone allows

- **How much of a page its keyboard leaves** depends on the browser. Brave makes the page lower, in a frame, too. Safari does so from iOS
  27.3 on (more above) where the page asks for it (`interactive-widget=resizes-content`; Pi's page does), and in a frame only if the page around
  asks, which Radius's doesn't. Before, only `visualViewport` tells how much.
- **What a browser lays over a page** no page can find out. Brave has its line there. So there is air.
- **The edges are the phone's.** From the left edge it goes back. Each thing that opens is a step in the page's history (Pi's
  `useSheet`), and where the phone has shown it leaving already (`hasUAVisualTransition`), we don't show it twice.
- **Pi's bar stays** while the grid is a thing in Coding. The day Kurowire is an app of its own (`chrome: "app"`), it can go while
  one writes: 52 px more.

## To test the real thing in his case

[radius-replica.html](radius-replica.html) is Radius's page around a Pi, as a phone gets it: layout, bar, the rights of the frame, and
Pi's host bridge. Pi draws its shared phone bar in it, and `useSharedPhoneBar()` is true. Give it out from another port than the Pi's,
and open `?pi=<address, encoded>`. With `&line` Brave's line lies over its end once a keyboard makes it lower.

A Pi for tests (`openPage`, `desk`) lets nobody frame it. In a driven browser that comes off for its first answer alone:

```ts
await page.route((to) => to.origin === pi.origin, async (route) => {
	if (!route.request().isNavigationRequest()) return route.continue();
	const response = await route.fetch();
	const { "x-frame-options": _x, ...headers } = response.headers();
	headers["content-security-policy"] = (headers["content-security-policy"] ?? "").replace("frame-ancestors 'none'", "frame-ancestors *");
	return route.fulfill({ response, headers });
});
```

The keyboard of the maintainer's iPhone, as a test can make it: `setViewportSize` to what was left of 735, one after the other: 700, 663, 626,
594, 567, 545, 528, 515, 505, 498, 493, 489, 486, 484, 483, 481, 481, 480, 479, from 100 ms after the tap on. `flows.ts` of the trial
does it.

**A simulated iPhone** is on this Mac, too: see [iphone/README.md](iphone/README.md). It has the real Safari, its keyboard and a real
finger. Brave isn't in it.

## The trial

Elanor's own parts, Kurowire's own faces, icons and themes, invented words, 212 KB. It has three forms: inside Radius's page (a page
around it with Radius's own viewport line, layout and rights for the frame), the same once that page is told of the keyboard, and a
page of its own. All commands from the repository's root.

| | |
| --- | --- |
| `node .agents/phone/trial/build.ts` | makes it, in `~/.cache/kurowire-phone/site` |
| `node .agents/phone/trial/serve.ts` | gives it out on `localhost:4390`. A phone reaches it by a port forward of Pi's. `/` is where one starts |
| `node .agents/phone/trial/measured.ts` | **what a phone said of itself**: how much of the page was seen before, while and after the keyboard came, where the box stood and whether it was covered, when it was told, and how many pictures came late. Sizes and times, nothing one writes |
| `node .agents/phone/trial/flows.ts [chromium\|webkit] [radius\|alone\|told]` | goes the ways a person goes, and says which don't lead where they should |
| `node .agents/phone/trial/speed.ts 6` | how many pictures come late on a processor six times slower |
| `node .agents/phone/trial/pictures.ts`, then `gallery.ts` | the pictures, and the page one starts from with today's beside them |

In the address: `?check` is one minute for the keyboard (does the box stand free? it goes up until one says yes). `?first` shows the
hints as on the first day. `?keyboard=336` draws a keyboard, for a computer. `?sector=fleet` has 300 cards, `?letters=200` large letters,
`?theme=pi`, `neon`, `deep-field` or `flight-plan`.

**Tried**, 30 December 2026. The ways a person goes: `flows.ts` says how many there are. Inside Radius's page all of them went, in
Chromium under real touches and in WebKit, where a finger can only tap from outside, so that three of them are left out. Among them
the keyboard of the maintainer's iPhone, step by step as it was told, with Brave's line over the page. In a page of its own, and once Radius's
page tells of the keyboard, all went before the keyboard was changed; since then in WebKit those that have to do with it. With the
processor six times slower and other work on the Mac, inside Radius's page, late pictures: with ten cards none, in moving, zooming,
opening and swiping. With three hundred 1 or 2 of 107 in moving, 2 of 65 in zooming, none or one of 19 in opening, none in swiping.

**On the maintainer's iPhone** (Brave, iOS 27.3.1, 440 × 735 inside Radius's page), two visits on 30 December 2026, late pictures: moving the map
20 of 1,464, zooming 2 of 307, a swipe 12 of 965, opening 10 of 172 (about one each time), going back none of 151. The slowest took
42 ms. All cards he opened were in "Core", which has ten.

**What it can't show**

- Pi's real conversations: what an agent runs, files, pictures, dictation, words as they come. So not how fast those are either.
- A keyboard in Safari, inside Radius's page. the maintainer's phone has Brave. What Safari does there comes from the simulated iPhone.
- Pi's sidebar and menus. They are drawn, and stay as they are.
