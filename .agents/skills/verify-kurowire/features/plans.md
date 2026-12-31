# An agent's plan

What an agent means to do, step by step, as it said it: a line in its card with how far it is and the step it is at, or all its steps. It never says more than the agent did.

## Sub-features

- `plan-line` and all its steps, by a press.
- `plan-short` in a small card, in a cell's row, from afar, on the sector's bar.
- `plan-end` a moment after the work.
- `plan-old` grey, with since when.
- `plan-kept` with the grid, over an update.

## How to get to it (user POV)

- Nothing to turn on: an agent that gives `report_status` its `steps` has one.
- A press on the line under a card's head, or under the head of what is read in a cell.
- Pointed at: the sector's bar, an agent's row in a cell, the bar of a small card.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Models are scripted: that a real one gives a plan where it should is for a real crew.

- **Read it.** Run `verify prove "is one line in its card, with the step it is at, and all of them by a press"`. Open or closed, it is so after the page is loaded again.
- **In short.** Run `verify prove "is told of on the sector's bar, and in a small card"`. Run `verify prove "is a bar in a cell's row, and a line over what is read there"`. The same number everywhere. Run `verify prove "is its steps on the card from afar, and a bar on one too small for them"`. No words there.
- **With what runs in the background.** Run `verify prove "stands over what runs in the background as one line over another, the words of both where the conversation's are"`. One edge, one height, and only "Running" moves.
- **It ends.** Run `verify prove "goes a moment after it is done, not before its agent is"`. Run `verify prove "ends a moment after the work: all of it done, its task answered, or left for something else"`. Run `verify prove "goes once the task it was for is answered, though not all of it was done, and never opens the card by two presses"`. Six seconds after the answer it is gone.
- **The state.** Run `verify prove "is Done where nothing is left of its plan, or it had none, and else that it answered"`. Run `verify prove "keeps Done from a cell too, while one of it isn't through"`. No tick beside an unfinished plan.
- **It gets old.** Run `verify prove "turns grey where its agent stopped before the end, says since when, and goes on as it does"`. Run `verify prove "goes only while its agent works on it"`. Nothing in a plan moves: that the agent works, its card says.
- **What agents say.** Run `verify prove "is given once, then only how much of it is done, and says the rest itself"`. Run `verify prove "is all done once the work is, is another one as it is given anew, and none by an empty list"`. Run `verify prove "stays as it was while something else is said or counted"`. Run `verify prove "is refused where it makes no sense, with what would"`. A refusal says what to do.
- **It changes.** Run `verify prove "is another one as its agent gives it anew"`. The steps of before are gone.
- **An update.** Run `verify prove "is one as it is, and what was stored then never had one"`. Run `verify prove "is what one who is dismissed is kept as: without a plan"`. Run `verify upgrade`. Grids of before are there as they were, and can have plans.

## Gotchas

- "Done" on a card says that its agent answered, not that its plan is through: both can stand there, the plan grey.
- What an agent is stored with is in two tables: the grid's, and that of whom an operator dismissed. That one keeps `AgentV1`.
- `done` with `of` counts something else than the plan.
