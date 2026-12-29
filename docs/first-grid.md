---
title: Your first grid
description: "Make a grid, start an agent, give it work, and what to try in the first five minutes."
---

![An empty grid. It asks what you want to do, with a field to write in, and offers four protocols below.](media/goal.webp)

## Make it

In a project: **New → Kurowire grid**. A grid is never in a session: its agents are sessions, and a session holds no others.
There are three ways in, and you can mix them:

- **Write to an operator**, an agent that can spawn others. Ask it to do something by itself, or put a crew together with
  it ("add someone for security, on a small model").
- **Start from a protocol.** Eight come with Kurowire as examples. Change anything once it is on the grid.
- **Spawn agents yourself** and connect them by hand.

A session you have already can go on a grid too, with all that was said in it: [Put a session on a grid](agents.md#put-a-session-on-a-grid).

Save an arrangement you want to use again as a protocol, or ask the operator to. Every grid offers it from then on.

## You have sessions already

Ten sessions in a project, and you want to know what came of them:

1. Right-click the grid, **Add something already here…**, **Tick all**, and put them on. They keep all that was said and stay at
   rest until somebody writes to them.
2. Add an [operator](operators.md): the arrow beside **Agent**, **Operator, without a role**. It reaches every agent on the grid at
   once. Any other agent needs an uplink.
3. Ask it, for example: *Ask everyone here what was done and what is still open, and collect it in one note.*

Each session that is asked does one run for its answer, on your model quota. An agent can't read a session that isn't on the grid.

## The first five minutes

1. **Say what you want.** Write a small task in the field and press **Start**. That spawns an operator with your words as its
   first message. It works alone, or spawns others if that helps.
2. **Watch it.** The card shows the conversation as it goes. When a second agent has something to do, a line between the two
   moves while the work is under way. If the work has several steps, the agent's [plan](cards.md#what-it-means-to-do-step-by-step)
   stands under its name: press it for all of them.
3. **Step in.** Click a card, press Enter and write. You can do that with any agent, at any time. A path in its answer
   [opens the file](cards.md#open-what-an-agent-names) over the grid.
4. **Look from afar.** Hold Ctrl or ⌘ and scroll out. Each card says who it is and how it does. ⇧1 brings everything into
   view.
5. **Connect two yourself.** Press A for another agent. Drag from a dot on one card's edge to the other card. Now they can
   give each other [tasks](tasks.md).
6. **Write down what should last.** Press N for a [note](notes.md). Every agent on the grid is told that it exists.
   Drag one onto another and hold it there for a moment, and both are on one card.
7. **Keep the arrangement.** If you want the same crew again, save it as a [protocol](protocols.md).

## Before you leave it alone

An operator may spawn agents, and there is no limit at first. Each agent uses your model quota. Merging and pushing stay with
you until you allow them. All of that is in [Guardrails](guardrails.md).

## How it uses Pi

- **From Pi:** the project it is made in, the sessions of its agents, and **New** in the project, where the grid is offered.
- **Kurowire adds:** the start page, the canvas and what stands on it.
- **Without Kurowire:** the sessions stay in the project. A grid itself only opens with the plugin installed.
