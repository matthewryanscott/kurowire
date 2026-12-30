# Kurowire on the phone

The design, for whoever builds it. How it feels is in the trial, how it looks in the pictures. What counts is here.

**In a sentence: the grid is a map, and a card is a place one steps into.** On the map one sees who is where and who needs one.
Inside there is one conversation, and one writes.

## Principles

1. **One bar, never two.** Pi's bar is there anyway, so our names stand in it.
2. **The thumb's line.** What one presses stands at the foot, in one line: who needs you, everything else, something new.
3. **In, next door, out.** A tap, a swipe, back. The same three everywhere, and no fourth to learn.
4. **Who writes has the screen.** Keyboard up: a name, the conversation, the box. The box rises with the keyboard, not after it.
5. **One foot.** The box one writes in, or the button that answers. Never both.
6. **As wide as the phone.** All the rest comes up from below, in Pi's own sheets. No card in a card.
7. **What moves, the phone moves.** One transform, or the browser's own scroller. Nothing is rendered while a finger is on the glass.
8. **Readable in the sun.** Letters keep their size however far out one is. A state is a sign, a word and a colour, never a colour alone.

## The map of screens

```
                          ┌──────────── swipe ───────────┐
   Sectors ──┐            │                              │
             ├── name ── MAP ── tap ──▶ INSIDE ◀──▶ the next one: agents, then notes
   Who is ───┘            │   ◀─ back ──  │
   here                   │               ├── name ──▶ Who is here, with a search
                          │               ├── plan ──▶ All its steps
      3 for you ──────────┼── straight ──▶├── ⋮ ─────▶ Files, background, role, uplinks, move, stop
      + ──▶ New: agent, note, cell, other │
      ⋯ ──▶ Map · All of it · Tidy up · What runs · Activity · Pick several · Daemons · Settings
   hold a card ──▶ lift it and move it, or let go for what one can do with it
```

Everything with a ──▶ to words is a sheet. Nothing is further than two taps from the map, and what one needs every time is one.

## In numbers

CSS pixels at 390 × 844, with the usual letters. What is made of letters is in rem and grows with them.

### The bar

| Where | What stands where |
| --- | --- |
| A page of its own | Pi's bar, 52 high. ☰ 48, back 40, the name, ⋮ 40, the account 44, 4 between them. **198 px for the name**, 168 at 360, 128 at 320 |
| Inside Radius's page | the bar is Radius's, 48 high, and Pi leaves the title out of it. A name gets a line of ours below, 44 high. On the map the sector's name lies on the ground, 8 from the top, 40 high |
| Turned | Pi's desktop form: its sidebar takes 304, its bar is a row of 40 without a place for a name. Ours is again a line of 44. It goes while the keyboard is up, and the box says whom one writes to |

The name is 17 px on a line of 20, how it does 12 on 16. What it waits on or why it failed, else its state and role.

**How the names get into Pi's bar.** One contribution, all of it `v1`:

```tsx
self.contribute(Components, [componentOf(TitleBarView, PhoneBar, { replaces: true })]);

function PhoneBar(model: TitleBarViewProps) {
	const { BuiltIn } = model;
	const isOnGrid = useOnGrid();
	return <BuiltIn {...model} title={isOnGrid && model.form === "phone" ? <Head /> : model.title} />;
}
```

It stands in for the bar of all of Pi, so whatever isn't ours goes through as it came. `Head` is `flex: 1 1 0; align-self: stretch`, so it takes exactly the room that is left, also when Pi shows a cloud or a hint
beside the account. Tried on Pi's real page at 390 and 320, with letters of 100, 135 and 200 %: in the middle of the bar, nothing
folded away, everything can be pressed. What doesn't work, so that nobody tries it again:

- `TitleBarItem` in the grid's view renders nothing: Coding shows that view as a hosted one.
- Three `TitleBarItem`s from a hold need a fixed width for the name, and that is wrong as soon as Pi shows one more sign.
- Through `CodingScreenTitle` two lines sit 5.5 px too low, because Pi's heading has one line.

Whether Radius's bar is there says `useSharedPhoneBar()`.

### The map

| | |
| --- | --- |
| Sizes | **Three abreast** (0.26: a card is 108 wide), where one begins. **Reading** (0.89: a card fills the width, 8 at each side). **All of it**, by the ⋯ or two fingers. From 0.08 to 1.6 |
| One begins | three abreast, with who needs you in sight, else the operator. Fewer cards are shown larger |
| Below 0.6 | a tile: face and sign, name 13, role and what it does 11, the plan's bar. The letters keep their size on the screen |
| | narrower than 74 without the role, than 46 only the face. Lower than 100 one line of what it does, than 68 none. Larger letters count as a smaller card |
| From 0.6 on | the end of the conversation, as still text, under the card's head |
| One finger | moves it after 8 px. It rolls on and loses 0.35 % of its speed in a millisecond. A third of a screen past its last card it follows a third of the way, and comes back in 260 ms |
| Two fingers | zoom about what is between them, and move it at once. Lift one, and the other goes on moving |
| Two taps on bare ground | from three abreast to reading and back, 300 ms. Tapped and slid: one thumb zooms, 130 px for twice the size |
| A tap on a card | under 8 px and 420 ms. It opens at once: no waiting for a second one. The card gives way after 60 ms (0.965) |
| Holding | 420 ms: the card lifts (1.06, its shadow 12/40). Moved, it is moved. Let go, its menu comes. On bare ground: something new, there |
| At reading size | it comes to rest with a card in the middle, if one is within 90 px of it |

**Cards are laid out as large as they are shown**, not at the grid's size and then made smaller: from afar a layer of the grid's size
has fifteen times the pixels of the screen. A move is a shift and nothing else. Only while two fingers zoom is the layer stretched,
by 1.7 at most, and 110 ms after they rest it is laid out anew, and sharp. What a tile has room for is worked out where its size is
known: asked by `@container`, it cost more than all the rest of a card.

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
| Opening | the page itself begins as large as its card, cut off where that ends, and grows to the whole screen: 300 ms, `cubic-bezier(0.25, 1, 0.5, 1)` (`movement.navigation`). It comes in over the card in the first 50 ms. One transform and one `clip-path` |
| Going back | the same the other way in 280 ms. In the last 100 the card shows through. The map was moved there before, if one had swiped on, and the bar is the map's from the start |
| Pulled down by the name | the page follows at 0.7 and gets a little smaller. Past 90 px, or thrown, it goes |
| Two fingers that close on it | leave it, too, once they are at 0.72 of what they were |
| The plan | a line of 36: the step, "3 of 5", and the bar at its foot. A press opens all of it. No plan, no line |
| The conversation | 14 at each side, 14 between two messages, at most 720 wide |
| The box | 10 at each side. Elanor's composer in one row, 48 high. Five lines at most, then it scrolls |

### The keyboard

| | |
| --- | --- |
| Rising | box and conversation rise together, 250 ms, `cubic-bezier(0.38, 0.7, 0.125, 1)`, by one transform. The page is laid out once, at the end |
| How high | what it was last time, kept by the screen's width. The first time 336. The phone tells it only once it is up: a difference rides on in another 250 ms. None within 900 ms, and none is expected any more until one is seen |
| The plan's line | gives up its 36 but for the bar, 3 |
| What is left of 844 | **392 for the conversation**, over a keyboard of 336. Today's opened card leaves 189. Without a keyboard 691 |
| Scrolling | the conversation stands on its end (`column-reverse`): the keyboard, the box growing and earlier messages move nothing one reads |
| The first tap | is ours: `preventDefault` in `touchend`, then `focus({ preventScroll: true })`. Else the phone pushes the whole page up to the field |
| Letters in a field | never under 16 px, or the phone zooms into it |

### The swipe

| | |
| --- | --- |
| Order | the grid's: by rows, each from the left. A cell, then who is in it. Then notes and groups |
| By | the browser: pages in a scroller, `scroll-snap-type: x mandatory`, `scroll-snap-stop: always`, 14 between two |
| Alive | the page one reads. The two beside it show the last four messages, still. One more at each side is an empty page, all others aren't there |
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

| | |
| --- | --- |
| A form, a list, settings | Pi's `SheetFrame`: over the whole screen, title left, Close right. What it is for is one button at the foot, 48 high and as wide as the screen, over the keyboard |
| What one can do with something | Pi's `RowSheet`: as high as its rows, a handle, who it is about |
| Rows | Pi's `RowList`: 56 high, 16 at each side, an icon of 22, two lines |
| Settings | a list of the five parts, then one of them with a way back. Never tabs that run off the side |

`dialogs/frame.tsx` draws all of ours: that one draws a `SheetFrame` where `useNarrowViewport()` says so, and most of the dialogs
need nothing else.

### Notes, groups, cells

A note is read over the whole screen, on paper of its tint. Its boxes can be ticked while reading. **Write** stands where the thumb
is. Then the text has the screen, and over the keyboard lie four signs (heading, bold, list, box to tick) and Done. A group is a
page with its notes in a list. A cell is one too: what it is for, who is in it, and a box to give all of them something to do.

### Nobody here yet

Kuro, one question, and the same box in the same place as everywhere. Over it the protocols, to the side.

## Turned, large, one-handed, still, read out

- **Turned.** Pi draws its desktop form from 768 px on, and a phone on its side is wider. Ours goes by height too: the phone's form
  below 768 wide, or below 480 high with a finger. Beside Pi's sidebar 540 × 350 are left. Of these the grid has 292 today, the rest is the list of sectors.
- **Large letters.** All of it is in rem, and Pi's bar grows along. At 200 % nothing is cut but by its own dots.
- **One hand.** What one needs each time is in the lower third. What is at the top has a second way: for back the phone's own swipe
  from the edge, two fingers, or pulling the page down.
- **Less motion.** Opening is a fade of 120 ms, closing at once. The finger still moves what it holds.
- **A screen reader.** The map is a list of buttons in the order of the swipe: "Tomas, Backend engineer, Running: Runs all tests,
  step 4 of 5". Pages beside the open one are `inert`. The bar names who is open. Not tried with VoiceOver yet.
- **Tablets** keep the desktop, with fingers.

## What the phone allows

- **The keyboard shrinks the page from iOS 27.3 on**, because Pi's page asks for that (`interactive-widget=resizes-content`).
  Before, it lies over it, and only `visualViewport` tells how much. The trial takes both.
- **In a frame nothing tells.** Radius shows Pi in a frame of its own. There the page can't know of the keyboard, whatever we build:
  the box rises by what it was last time, else by 336, and a hint of a gap or an overlap may be left. **One word in Radius's page
  would end that**: the same `interactive-widget=resizes-content` in *its* viewport line.
- **The edges are the phone's.** From the left edge it goes back. Each thing that opens is a step in the page's history (Pi's
  `useSheet`), and where the phone has shown it leaving already (`hasUAVisualTransition`), we don't show it twice.
- **Pi's bar stays** while the grid is a thing in Coding. The day Kurowire is an app of its own (`chrome: "app"`), it can go while
  one writes: 52 px more.

## The trial

Elanor's own parts, Kurowire's own faces, icons and themes, invented words, 212 KB. All commands from the repository's root.

| | |
| --- | --- |
| `node .agents/phone/trial/build.ts` | makes it, in `~/.cache/kurowire-phone/site` |
| `node .agents/phone/trial/serve.ts` | gives it out on `localhost:4390`. A phone reaches it by a port forward of Pi's |
| `node .agents/phone/trial/flows.ts [webkit]` | goes twenty ways through it and says which don't lead where they should |
| `node .agents/phone/trial/speed.ts 6` | how many pictures come late on a processor six times slower |
| `node .agents/phone/trial/pictures.ts`, then `gallery.ts` | the pictures, and the page with today's beside them |

In the address: `?keyboard=336` draws a keyboard, for a computer. `?shared` is the form inside Radius's page. `?sector=fleet` has
300 cards, `?letters=200` large letters, `?theme=pi`, `neon`, `deep-field` or `flight-plan`.

It writes down what the phone measured (sizes, when the keyboard came, how long each picture took), in
`~/.cache/kurowire-phone/measured.jsonl`. Nothing one writes is in it.

**Tried**, 30 December 2026: all twenty ways in Chromium under real touches, seventeen in WebKit, where a finger can only tap from
outside. With the processor six times slower and other work on the Mac, late pictures: ten cards none in moving, zooming and
swiping, one of 19 in opening. Three hundred: 5 of 107 in moving, 4 of 57 in zooming, none in opening and swiping.

**What it can't show**

- Pi's real conversations: what an agent runs, files, pictures, dictation, words as they come. So not how fast those are either.
- The iPhone's own keyboard, before somebody holds one: there is no simulator on the Mac. It is written for it, and measures it.
- Pi's sidebar and menus. They are drawn, and stay as they are.
