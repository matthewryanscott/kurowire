---
title: Questions people ask
description: "What Kurowire needs and costs, how many agents it runs, whether they may merge and push, and why there is a face on every card."
---

## Before you start

### Do I have to work in a certain way?

No. One agent with a schedule is a fine grid, and so are thirty in six worktrees. Operators, uplinks, cells, sectors, notes and
daemons are there when they help. An agent does what its role and your words say.

### What is wrong with a chat?

Nothing, for one question. A project has many at once, and they depend on each other. A list of chats doesn't show how, and each
new one starts without what the others know. [Why a grid](why.md) says more.

### Isn't every card a thread, too?

A card holds one conversation, so yes, a short one. The project is what stands around it: other agents, notes, branches and the
lines between them. You never have to scroll through one to find another.

### What do I need?

[Pi Roam](https://pi.dev/roam) 1.10 or newer, which is in public alpha, on macOS or Linux. [Sectors](sectors.md) need git.

### What does it cost?

Kurowire is free and open source under the MIT license. Agents use the models you set up in Pi, and your quota for them. Every
card shows what it has cost. Give simple roles a smaller model, or [cap the number of agents and messages](guardrails.md).

### How many agents can it run?

Kurowire sets no limit. Your machine and your model quota do. Each grid has a [setting](settings.md) that caps it.

## What agents may do

### Is a sector a sandbox?

No. A worktree keeps branches and files apart, but agents still run commands as in any Pi session. Telling them not to push is
an instruction, not a lock. Files that git ignores, such as `.env`, are copied in so your project runs there.

### Can agents merge and push on their own?

If you let them. Both are [guardrails](guardrails.md) in a grid's settings, and both are off at first. A merge with conflicts is
refused, and your branch stays as it was.

### Who can edit a global note?

You. Agents in every project read it, so none of them changes it on its own. A guardrail in a grid's settings lets the agents of
that grid do it, and it is off at first.

## And one more

### Who is that with the eyes?

Kuro. That is Japanese for black, and 黒 is how it is written. Here the character opens its eyes and looks back. On the grid
every agent has [this face](cards.md). It looks down while it works, opens its eyes wide when it needs you, and sleeps when there
is nothing to do.

<img src="kuro.svg" width="100%" alt="Kuro's seven faces: ready, at work, waiting for another agent, in need of you, with an answer you haven't seen, asleep, and failed.">
