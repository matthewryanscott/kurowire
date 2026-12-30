---
title: Sectors, worktrees and merging
description: "Give agents a git worktree of their own, see how each branch stands, merge it or close it."
---

![The sectors at the left, each a card: one is merged, one is ready to review, and two are at work, with a bar for how far they are. Their operator waits for them.](media/sectors.webp)

A **sector** is another grid in the same project. **Core** is the project itself.

If you know `git worktree add`, you know most of it: a second checkout of the same repository, in its own folder, on its own
branch, made and cleaned up for you, with a grid of agents on it. You choose it when you open a sector. The other choice is
**The project's folder**: a grid of its own, and no worktree.

| Without a worktree | With one |
| --- | --- |
| Two agents change one file and undo each other's work | Each sector has its own copy of every file |
| A branch switch pulls the ground from under a running agent | Your checkout stays where it is; every branch is checked out at once |
| An experiment leaves your folder half changed | Close the sector, and nothing happened |
| You review a mix of several agents' changes | One branch and one diff for each sector |

**Some uses:** several features at once, a risky refactor or upgrade, a fix while a feature is under way, two attempts at one
problem to compare, a pull request to look at, tests or a dev server on one version while you change another. Much works
without one: research, writing and planning, or one agent's small change. A cell is something else: it says who can talk to
whom, a sector on which files they work.

## Open one

Press **T**. Say what it is for, and choose **Its own git worktree** or **The project's folder**. For a worktree you can also change:

- **Branch:** made from the sector's name unless you write another.
- **Starts from:** your current branch, or any branch or commit.
- **Copy uncommitted changes too:** offered when the project has some.

Good to know:

- A sector's folder is beside the project, in `.kurowire/<project>/<branch>`. What git ignores (dependencies, `.env`) is
  copied there so it runs at once; build outputs are not. **Agents there can read what is in `.env`.**
- Moving an agent at work to a sector with another folder asks first: it goes on there from its next step.
- You and operators can give a sector another name. Its branch and folder keep theirs, and Core stays Core.

## See how it goes

Each sector is a card in the list at the left. From top to bottom:

- **Its name**, and a dot for each agent: filled while it works, open while it waits, amber when it needs you, green when it has
  an answer you haven't seen.
- **What goes on**, what needs you first: who asks or is blocked, then who works, on which task (a ring), then what
  [runs in the background](background.md) (a square, with its clock), then whom they wait for. "Ready to review" and "Done"
  stand there until somebody begins something. While nothing goes on, "Last:" says what was reported last.
- **How far it is**, as a bar with "3 of 7". It is only drawn from what was counted: the steps of an
  agent's [plan](cards.md#what-it-means-to-do-step-by-step) (point at the bar for all of them), others it counts
  ([`report_status`](tools.md#every-agent)), or else how many of the tasks given there are answered ("2 of 4 tasks"). It stays
  between two turns and while the agent waits, and goes once the work is through.
- **How its branch stands**: an arrow up for commits to merge (red if they would conflict), an arrow down for commits your
  branch has and it hasn't, a pencil for changed files that aren't committed. Point at one for the whole sentence; with the keys,
  the card says all of them.

**Merged** comes with a tick and when that was, and the card steps back: nothing in it needs you any more. It is read from
git, so it holds for a merge by hand and for a single commit too, and never for a branch nobody has committed on. A new
change brings the card back. If you squash by hand and those lines change again before Kurowire has looked, it can't tell, and
goes on saying that there are commits to merge.

A folded list has each sector's icon with one mark for how it does. A sector folded in Pi's sidebar has its mark too.

## Merge

![The dialog to merge a sector: the branch, its commits and lines, a message, and whether the sector is closed after.](media/merge.webp)

- **Its bar**, at the top left in the sector, has **Merge…**, its branch, the signs of its card, and the lines added and
  removed. Where there is less room, what is last goes first, and the button always stays.
- A merge is refused, changing nothing, while either side has uncommitted work or it would conflict.
- **Merge…** shows what would be merged, and merges nothing until you say so there. It looks at git anew first, and its
  button is off until it has. It also closes the sector unless you
  switch that off, and names whose sessions go to the archive with it.
- It merges on this machine, into the branch your project is on. Nothing is pushed.
- **As a single commit** squashes. There is no undo: git can take a merge back.
- If it would conflict, merge the project's branch into the sector's first. An agent in the sector can do that. Commit, then merge
  again.
- Operators may open and close sectors. Merging is yours, unless you allow it in **Settings → This grid**.

## Close

- Closing a sector deletes its folder and branch and archives its agents, who work outside it once you restore them. Work that
  wasn't merged is kept in git under `refs/kurowire/closed/…`; `git branch rescued <that ref>` brings it back.

## Limits

- A worktree keeps files and branches apart. It is not a sandbox: an agent has a shell and can reach other folders.
- Two agents in one sector share its folder.
- What isn't committed can't be merged.
- Worktrees need git and macOS or Linux on the project's machine.

## How it uses Pi

- **From Pi:** the project and its folder, the connection to its machine, and the folder a session works in.
- **Kurowire adds:** the git commands. It runs `git worktree`, `git merge` and a few more on the project's machine, and
  never `git push`. That a branch was merged it writes into git's own settings of that branch (`branch.<name>.kurowire-merged`);
  they go when the branch does.
- **Without Kurowire:** the branches and worktrees are ordinary git. `git worktree list` shows them, and you can merge and
  remove them by hand.
