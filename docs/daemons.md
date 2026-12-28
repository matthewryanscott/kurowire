---
title: Daemons
description: "Send an agent a prompt by the clock: every so often, on days you pick, or once."
---

A daemon sends an agent a prompt by the clock. Use one for a nightly check, a morning report or a reminder in two hours.

![The list of daemons: a morning report on weekdays, a check every six hours, a clean-up on Fridays.](media/daemons.webp)

## Start one

1. Open **⋯ → Daemons**, "Daemons of the grid…" in ⌘K, or **Start a daemon** in an agent's menu.
2. Give it a name, the agent and the prompt.
3. Choose when: **On days** at a time, **Every so often** in minutes (at most a week), or **Once**.

An operator can do it too, if you ask it.

## Run, pause, delete

In the list, **Run now** sends the prompt at once. The switch pauses a daemon. **Delete…** asks first.

## When it doesn't run

- A daemon runs while Pi does. A turn that was due while Pi was off is missed once it is more than ten minutes late.
- On a frozen grid nothing is sent.
- A turn is skipped while its agent is busy.
- The list says what became of the last turn.
- Times are those of the machine Pi's server runs on.

## How it uses Pi

- **From Pi:** the session that gets the prompt, and the server that runs all the time.
- **Kurowire adds:** the clock and the list. The prompt comes under the daemon's name, not under yours.
- **Without Kurowire:** no daemon runs.
