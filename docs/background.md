---
title: What runs in the background
description: "See builds and servers that agents left running, read their output, and stop them."
---

An agent can start something that takes hours, a build or a server, and end its turn. The agent is at rest then, what it
started isn't. You see it without anybody reporting it: a line with a square on the agent's card, open, collapsed or from
afar, with the name of the script, how long it has run and the last line it wrote. In a cell it is in the agent's row. The list
of sectors names it instead of "Nobody at work", the top right counts it ("2 in the background"), and so does the grid's row
in Pi's sidebar.

A run is over when the script you see is through, whatever it left behind. A server it started and left running is a run of its
own from then on. The helper Pi keeps its terminals with is none.

A press opens all of them: the whole command, its folder, the end of what it writes, **Stop…**, and **Don't count it** for a
server that is there to stay. What ended in the last day stands below. It says "ended", because from outside nobody can tell
how: open its output, or let the agent say. Those who may not read an agent's conversation see that something runs, not what.

When you stop, remove, merge or close, the question names what goes on in the background, with a switch to end it too. The
switch is on for the kill switch and where the folder goes with the sector.

Kurowire knows what runs from the machine itself, on macOS and Linux: what an agent's command left behind, and what runs in
the terminals of its session. It doesn't know of what was started before this version was in your Pi, or on another machine than
the project's.

While an agent works, its collapsed card says what it does this minute. Once a step has taken longer than a minute the card
says how long, so one that hangs is seen.

## What an agent can add

An agent can give a run a better name, say how far it is or how it ended, and be told when it ends. The tool is
[`background`](tools.md#every-agent).

## How it uses Pi

- **From Pi:** the agents' shell and Pi's terminals, where these processes start.
- **Kurowire adds:** the mark on each command by which a process is known to be an agent's, and the list. It asks the
  machine with `ps`.
- **Without Kurowire:** the processes run on, but nothing on the page says so once the agent is at rest.
