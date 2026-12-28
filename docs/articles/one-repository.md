---
title: Several agents, one repository
description: How to have agents work on one repository at the same time without undoing each other's work, with a sector and a git worktree for each piece.
type: blog
date: 2026-12-28
draft: true
---

Two agents in one folder are like two people at one keyboard. One runs the tests while the other is halfway through a
rename. One switches the branch, and the files change under the other. In the end you review a mix of both.

Git has had an answer to this for years: `git worktree`. It gives one repository several folders, each with its own branch. This
article shows how to use worktrees with agents on a [Kurowire](../index.md) grid, and where they stop helping.

## Cut the work first

A worktree keeps files apart. It doesn't make two pieces of work independent. Before you open anything, ask of each piece:

- **Can it be merged on its own?** If not, it is a part of another piece.
- **Does it touch the same files as another?** Then do them one after the other, or give both to the same agent.
- **Does one need what the other makes?** Do that part first, merge it, and start both from there.

Search, reviews and gift cards of a shop can go side by side. "Rename the user model" and "add a field to the user model" can't.

## Give each piece a sector

On a grid, press **T** for a new [sector](../sectors.md). Say what it is for, and leave it at **Its own git worktree**. Kurowire
then does what you would do by hand:

1. It makes a branch, named after the sector unless you name it, and a worktree beside your project, in
   `.kurowire/<project>/<branch>`.
2. It copies what git ignores into it, such as installed dependencies and `.env`. Build outputs such as `dist` stay behind. So
   the project can run there at once.
3. If you have uncommitted changes, it offers to copy them too.

Agents you spawn in the sector work in that folder. Your own checkout stays on its branch, and you can go on working in it.

Know this about step 2: an agent in the sector can read the `.env` it was given. Keep keys for production out of it.

## Decide who talks to whom

A sector says on which files agents work. It says nothing about who talks to whom. That is what
[uplinks](../tasks.md) are for, and they go across sectors.

A simple arrangement for three features:

- An [operator](../operators.md) in Core, the sector that is the project itself. It hands out the three features and reads the
  answers.
- One builder in each sector.
- One reviewer, with an uplink to each builder.

The protocol **Parallel sectors** starts you off with an operator and a reviewer. The operator opens the sectors when it knows
the features.

Two agents in the *same* sector still share a folder. That works when only one of them writes, as with a builder and a
reviewer. For two who write, open two sectors.

## What still collides

Worktrees share a machine. These things are not kept apart:

- **Ports.** Two dev servers want the same one. Tell each agent which port is its own.
- **Databases and other services.** The copied `.env` points all of them at the same database. A migration in one sector changes
  it for all.
- **The model quota.** Three agents use it three times as fast.

A text for all agents on the grid, in **Settings → [System prompt](../settings.md#system-prompt)**, is a good place for such
rules.

## Merge one at a time

When a sector is ready, press **Merge…**. You see the commits, the lines and the branch it goes into. Nothing happens until you
confirm there. Only what is committed can be merged.

Kurowire refuses a merge, and changes nothing, in these cases:

- The sector has uncommitted work, or your project has changes that aren't committed.
- The merge would conflict. It names the files.

After the first merge the other sectors are behind. For a conflict, let the agent that wrote the branch solve it: ask it to
merge your branch into its own, resolve what conflicts, run the tests and commit. It knows best what its change was for, and
your branch stays clean meanwhile. Then merge again.

Kurowire merges on your machine and never pushes.

## Or throw it away

Not every attempt is worth keeping, and that is a good use of a sector. Open two for one problem, compare, merge one and close
the other. Closing deletes the folder and the branch. Work that wasn't merged is still in git, under
`refs/kurowire/closed/`. This brings it back:

```sh
git for-each-ref refs/kurowire/closed
git branch rescued <one of these>
```

## When you don't need any of it

One agent with a small change can work in your folder. So can agents that read, research or write plans. A worktree costs disk
space, a merge and some attention. Open one when two would write at the same time, or when you may want to throw the result
away.
