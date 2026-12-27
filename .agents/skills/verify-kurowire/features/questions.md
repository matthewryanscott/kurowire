# Questions of agents

An agent asks the person for a decision that is theirs, as a request of Pi's: Pi keeps the questions, counts them and lists them in its Inbox, and Kurowire puts the form on the card and says who waits. It is one or several questions of one matter, with choices, one it suggests, and something to look at first. It waits, and every place that says how it does says so. The person answers with a press, in words, or both, all of it or some; the agent reads it as one message.

## Sub-features

- `ask-tool` `ask_person`: what it refuses, and that Pi asks too.
- `ask-shown` "Needs you" on the card, at the top, in the sector list and in Pi's sidebar.
- `ask-answer` pick one or several, one's own words, "All as suggested", "Skip", some now and the rest later.
- `ask-scroll` it scrolls with the conversation, opens at its beginning, and pulls nobody back.
- `ask-keys` all of it by the keys.
- `ask-draft` what is filled in stays, through a reload and in another window.
- `ask-where` on the card, in the agent opened large, in a cell, in its session, on a phone, in Pi's Inbox.
- `ask-task` what a question means for the task its agent is at.
- `ask-rights` who may answer, and what others see.

## How to get to it (user POV)

- At the end of the conversation with the agent that asks, where it scrolls as the last message; "1 question ↓" leads there. "3 for you" at the top, or `nextWaiting` (`.`), goes to the next one with the keys on its first question.
- The same opened large and in its session. In Pi's Inbox it stands by itself.
- Agents: `ask_person`.

## Driving it with verify

Preconditions:

- `verify doctor` is good. The scripted model calls `ask_person` with what the test gives it.

- **It waits for you.** Run `verify prove "show at once that one waits: its card, the count at the top, its sector and Pi's sidebar"`. Run `verify prove "waits for the person, on the grid and in Pi's Inbox, and its answer sets the agent to work"`. Amber and wide eyes, until it is answered.
- **Answer it.** Run `verify prove "are answered by a press, some of them now, and keep the rest"`. Run `verify prove "take one's own words, and nothing where there is nothing said"`. Run `verify prove "stays open where only some of it is answered, until the rest is"`. The agent's conversation has each question with its answer, and what is open still.
- **Scroll.** Run `verify prove "open at their beginning, with Send in reach and the message box below"`. Run `verify prove "scroll with the conversation, the pointer over them, and stay where one scrolled"`. Run `verify prove "come into sight as the keys go to them, and what follows the answer is followed"`. `verify webkit` does the same in the engine of Pi's Mac app, on a zoomed card too.
- **By the keys.** Run `verify prove "are answered by the keys alone: to it with a full stop, numbers, Enter, letters, and sent"`. Run `verify prove "begin one's own words with a letter, and give the keys back with Escape"`. Nothing on the grid happens at those keys.
- **What the agent reads.** Run `verify prove "is told with each question, so it means the same on its own, and says what is open still"`. Run `verify prove "answers all of it where it is said to all of it alone, else what was picked or written"`.
- **Skip.** Run `verify prove "is skipped, here or in Pi's Inbox, and the agent is told that this is neither a yes nor a no"`.
- **Half done.** Run `verify prove "keep what one filled in through a reload, and show what one does in another window"`. Run `verify prove "keeps what one filled in for that person alone, until it is sent"`.
- **Elsewhere.** Run `verify prove "are answered in the agent opened large, as in its session"`. Run `verify prove "are answered beside the rows of a cell"`. Run `verify prove "fit, and are answered there"`. The last one answers in Pi's Inbox what was picked in the session, on a phone.
- **What it asks.** Run `verify prove "have what to look at first, and one that goes on meanwhile stands there in a line"`. Run `verify prove "is refused where it can't be answered as it stands, and says why"`.
- **Its task.** Run `verify prove "is open until the agent has read the answer, and is answered by what it says then"`. Run `verify prove "is open while a part of it is, and answered by what is said to the last"`. Run `verify prove "is answered without the person where the agent goes on meanwhile"`. Run `verify prove "keeps its own words where another is given meanwhile: the answer is read once that is done"`. Run `verify prove "gets a person's answer though the grid is frozen, and its own once it isn't"`. Run `verify prove "has an answer that was written down as the server went, once"`. The giver gets the words said to the answer, never "I asked".
- **Who may.** Run `verify prove "is answered once, and by those who may write to the agent; others see that it is open"`. Run `verify prove "say that one waits and for whom, and have nothing to press"`.

## Gotchas

- `h.click` presses what is in view: a question further down is scrolled to first (`presses` in the test).
- For its first second the form sees to its place itself, unless one scrolls by the wheel, a finger or a key.
- Pi's list stands on its head in WebKit without scroll anchoring, and WebKit places what sticks wrongly on a zoomed card: look there after a change of `questions/place.ts`.
- A question an agent goes on without (`meanwhile`) is a line, not a form, and nobody "needs you".
- Pi takes a request for closed once its session is archived. The question is on the card still when the agent is brought back.
