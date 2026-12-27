# Guardrails, freeze and the kill switch

What operators may do by themselves is set by the person, and everything can be held or stopped at once.

## Sub-features

- `limit-spawn` whether, and how many agents.
- `limit-merge` merging finished sectors.
- `limit-push` pushing and pull requests.
- `limit-globals` whether agents change global notes: not at first.
- `limit-hourly` messages an hour.
- `own-words` what a person says to every agent on the grid; Kurowire's own text is there to read.
- `freeze` nothing goes out.
- `kill` all who work stop.
- `asks` whatever leaves the grid, ends work or can't be undone in full asks first.

## How to get to it (user POV)

- The gear at the top right, dock ⋯ "Grid settings", "Guardrails" on the start page. Who may only look has none of them.
- `freeze` in ⌘K, Grid settings; "Frozen · Unfreeze" at the top.
- "2 running" at the top right while somebody works: a card with Freeze and the kill switch, which says by name what ends.
- `freeze` has no key.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Set.** Run `verify prove "offers protocols, daemons and settings"`. Run `verify prove "keeps the limits one types in"`. They are stored, for every person.
- **Freeze and stop.** Run `verify prove "freezes the grid and unfreezes it, and the kill switch stops who works"`. Run `verify prove "freezes from its settings, and says so on the grid until it is taken back"`. Run `verify prove "is held while the grid is frozen"`. Run `verify prove "has its answer held when the grid is frozen meanwhile, and told once it goes on"`. Run `verify prove "nothing goes out while it is frozen, not a daemon either"`. What runs goes on to its end, nothing new is given, not by a daemon either; what was held goes out once it is unfrozen. After the kill switch nobody runs.
- **Nothing leaves without a question.** Run `verify prove "asks of an agent at rest, by its menu, by the keys and as it is done again"`. Run `verify prove "asks of a note, in few words, by its menu, by the key and as it is done again"`. Run `verify prove "asks of a cell, whether its agents go or stay, by its menu, by the keys, and as it is made and unmade"`. Run `verify prove "lets nothing through that is held or pressed twice, nor Enter after it"`. Run `verify prove "says first that many go at once, or all of a sector, and Undo brings back who led whom"`. Nothing on the grid changes before the yes; Undo brings back roles, uplinks, operators and leads, not daemons.
- **Asks first.** Run `verify prove "says what ends with who is at work, by the menu and by the key"`. Run `verify prove "says which tasks and daemons end with one that is taken off and kept"`. Run `verify prove "stops only once one says so, and says who goes on by what it still waits for"`. Run `verify prove "says so when who was to be stopped is through meanwhile"`. Run `verify prove "says of a cut uplink, which goes at once, and a dissolved cell that they are undone by a press"`. Escape and Enter leave the grid as it was; the button does it. Every action there is, and why it asks or doesn't, is in [actions](../references/actions.md); run `verify prove "name every test, command, tool and change there is"`, which fails with a change that isn't on it.
- **Undone by its own message.** Run `verify prove "takes back what a message says by its own Undo, which goes once it can't by itself"`. Run `verify prove "keeps an Undo over what is done to others, moved and grouped"`. Run `verify prove "is taken back by itself, whatever was done to others since, and done again"`. Run `verify prove "isn't, once something was done to what it is on or needs, until that is taken back"`. Run `verify prove "that is refused as it is undone or done again stays where it was"`. The agent the message names is back, and nobody else.
- **What it says ends, ends.** Run `verify prove "names the tasks that end where one waits for a helper too, and not the one that goes on"`. Run `verify prove "says the same by the kill switch, of all who work"`. Run `verify prove "is what a stop leaves of what its agent is on and what waits for it, not of what waits for a helper"`. Run `verify prove "says of a grid that is deleted that runs go on, and that nobody is told"`. The tasks it names are cancelled by the stop, and no other.
- **What is said nowhere else stays.** Run `verify prove "keeps the message with where a closed sector's work is until it is closed"`. Run `verify prove "stays until it is closed where what it says is nowhere else, however many come after it"`.
- **Undo stays in reach.** Run `verify prove "with something to press stays though many come after it that only say that something was done"`.
- **Messages stand still.** Run `verify prove "keeps each message where it is while others go, and nothing under a press that was one"`. Run `verify prove "stays where it came while others above it go, and is gone with all of them"`. Run `verify prove "isn't over while it is pointed at, and nothing takes its place once it was pressed"`. Run `verify prove "gives its room to the next one where there are many"`. A second press goes to nothing.
- **Settled meanwhile.** Run `verify prove "says so when nothing is left of what it asks, and has only the way out"`. Run `verify prove "says who goes on for a task that is to be taken back, and what became of it meanwhile"`. Run `verify prove "removes a cell with who joined it while it asked, as it says"`. Run `verify prove "says that who gave a task hears of its end only later while the grid is frozen"`. A dialog that is open says what is true now.
- **How many.** Run `verify prove "adds no more agents than a person set, however many it asks for at once, and none once told not to"`. Run `verify prove "bound how many agents operators add"`. The refusal says the limit.
- **Merging.** Run `verify prove "may not merge by default, and an agent that isn't one may do nothing of it"`. Run `verify prove "a merge is refused to an operator that isn't allowed, and there is no such tool"`. Git's log has no merge.
- **Global notes.** Run `verify prove "is read by an agent, which changes it only once a person lets those of its grid do that"`. Run `verify prove "is as closed to a subagent, and to a session on no grid whatever a grid allows"`. Run `verify prove "is looked at and not touched where it is a board or a widget"`. Run `verify prove "is asked about by its id whatever an agent does to it, and nothing else is"`. Run `verify prove "is the person's to change while it is global, unless they let the grid's agents do it"`. The document's own text, and what the agent was told.
- **An hour.** Run `verify prove "no more messages than were set go out in an hour"`. The rest is refused.
- **Told.** Run `verify prove "tell an operator what it may do by itself, and what is the person's"`. The briefing says what holds.
- **One's own words.** Run `verify prove "read what a person says to all of them after Kurowire's own text, and none of them can change it"`. Run `verify prove "shows what agents are told behind a row of its settings, Kurowire's to read and one's own to write"`. Run `verify prove "reads what is said to every agent, and can't write it, nor once one may no longer"`. The agent's conversation has them in a piece of their own.
- **Older grids.** Run `verify prove "stand open where a grid from before had none, what a person had set kept"`. Nobody finds their grid locked.

## Gotchas

- Not pushing is told to agents, not enforced: they have a shell. Say so; don't report it as a lock.
- The lock on global notes stands before every tool of every agent in this Pi (`lock.ts`), also of one on no grid. It goes by the tool's name and the thing's id.
