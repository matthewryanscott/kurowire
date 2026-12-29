# What runs, and what runs on without its agent

A card says what its agent does this minute, and for how long once that is long. What an agent left running (`nohup`, `&`, a server, a job in one of Pi's terminals) is seen on the grid as it runs, though its agent is at rest and nobody reported it.

## Sub-features

- `step` what an agent at work does now, and how long that has taken after a minute.
- `run-line` a run on its agent's card: name, clock, last line; open, collapsed, from afar, in a cell's row.
- `run-count` at the top right, in the list of sectors and in Pi's sidebar.
- `run-list` all of them, whole, with "Don't count it" and "Stop…".
- `run-ends` ended, done, failed or stopped; its agent told of it.
- `run-stake` the kill switch, Stop, Remove, Close sector and Merge say what goes on.

## How to get to it (user POV)

- Nothing to switch on: an agent starts something and ends its turn.
- The line on a card, "… in the background" at the top right: both open the list.
- An agent names one, says how far it is and has itself woken by `background`, in scripts.

## Driving it with verify

Preconditions:

- `verify doctor` is good. macOS or Linux: a run is found with `ps`, by the marks in `~/.cache/kurowire/runs`.

- **On the card.** Run `verify prove "stands on the card once its agent is at rest, with its name, a clock and its last line"`. Run `verify prove "is there collapsed, from afar and after a reload"`. Run `verify prove "is there in a cell's row"`. The same name each time, a clock that goes, a square beside it.
- **Counted.** Run `verify prove "is counted at the top right and in the sidebar, and the list of sectors never says nobody is at work"`. Run `verify prove "is never nobody at work while something runs"`. The number is what `ps` shows.
- **All at once.** Run `verify prove "ends by the kill switch while no agent works"`. Nothing runs any more.
- **On the page alone.** Run `verify prove "shows what runs before what ended, and nothing that ended before its agent was asked again"`. Run `verify prove "keeps what it knows of the runs while the grid can't be asked"`.
- **The list.** Run `verify prove "opens by a press on its card, folds, and is read again while one looks"`. Run `verify prove "stands beside its agent in the grid's folder in the sidebar"`. Run `verify prove "opens whole by a press, isn't counted once one says so, and stops only after a question"`. Nothing ends before "Stop it".
- **What ends.** Run `verify prove "says as an agent is removed what of it goes on, and ends that too if one wants"`. The dialog names it.
- **On the machine.** Run `verify prove "is on the grid by itself, with its name, its folder and its last line, and is over once it is"`. Run `verify prove "is seen from a script too, and from what left its group; a command that is over leaves nothing"`. Run `verify prove "is stopped by a person with all it started, and nobody else's is"`. The conversation shows the command as its agent wrote it, and no mark stays behind.
- **In a terminal.** Run `verify prove "is seen in one of Pi's terminals too, and not once only its shell waits there"`. The job is there, the shell alone isn't.
- **What it left behind.** Run `verify prove "ends and wakes its agent though Pi's own helper stays behind; a server it left goes on as a run of its own"`. Run `verify prove "is over after a restart of Pi too, and what it left behind goes on, by itself and once"`. Run `verify prove "is over with what it began itself: what that left behind is a run of its own, and Pi's helpers are none"`. The helper runs still as the run is over.
- **After a restart.** Run `verify prove "runs on through a restart of Pi, and is known by its name after it"`. The same run, since the same time.
- **Its agent.** Run `verify prove "has a better name from its agent, who is told when it ends"`. Run `verify prove "is the one that runs where an earlier one was called the same, and the earlier one once its agent says how it ended"`. The words come to its conversation.
- **Who may know.** Run `verify prove "says no more than that something runs to whom Pi doesn't show the agent"`. No name, no command, no output.
- **The rules alone.** Run `verify prove "is its script or its program, never its whole line"`. Run `verify prove "leaves out what Kurowire put before it"`. Run `verify prove "tells what goes on alone from a command its agent is at"`. Run `verify prove "doesn't take a number that is another's by now for the agent's"`. Run `verify prove "knows what left its group by its environment, and what runs in a terminal"`. Run `verify prove "reads how long, and lines as a terminal shows them"`. Each by itself, on made up answers of `ps`.
- **This minute.** Run `verify prove "has not ended while it runs, and says what runs now"`. The step's time is that of the answer that called it. Run `verify prove "says what an agent at work does this minute, and how long once that is long"`. Nothing in the first minute, a clock after it.

## Gotchas

- A run is over with what its command began itself. What a script leaves running (a server) is a run of its own from the next look on; the helper Pi keeps terminals with (`pi-env hold`) never is one.
- How something ended can't be known from outside: it says "ended" unless its agent, or a person who stopped it, says more.
- What began before this version was in Pi has no mark and isn't found.
- On macOS the environment of Apple's own programs can't be read: one of those that leaves its command's group is missed. In the group it isn't.
- A start shows after two to five seconds, an end within five.
- What an agent starts on another machine than its project's isn't looked for.
- A job in one of Pi's terminals has no last line here: open the terminal.
