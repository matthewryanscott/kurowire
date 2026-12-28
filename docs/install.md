---
title: Install
description: "What you need, how to install, update and remove Kurowire, and what it has access to."
---

## What you need

- [Pi Roam](https://pi.dev/roam) 1.10 or newer, which is in public alpha.
- For [sectors](sectors.md) with a git worktree: git, and macOS or Linux on the project's machine.

Kurowire has no account and no service of its own. Its agents use the models you set up in Pi, and your quota for them.

## Install

In Pi, open **Plugins → Add plugin** and paste:

```text
git:github.com/pasevin/kurowire
```

Or in a terminal on the machine Pi runs on, while Pi runs:

```sh
pi-roam plugin install git:github.com/pasevin/kurowire
```

It is on npm too, as `npm:kurowire`.

**To stay on one version**, add it to the address: `git:github.com/pasevin/kurowire@v` or `npm:kurowire@`, then the number.
The [changelog](https://www.kurowire.com/docs/changelog) lists them.

## Update and remove

Pi's Plugins page says when there is a new version. In a terminal:

```sh
pi-roam plugin update
pi-roam plugin remove git:github.com/pasevin/kurowire
```

The first updates every plugin. The second takes the address you installed from.

## What it has access to

Like any Pi plugin, Kurowire runs with access to your Pi's data. Its agents have a shell, as in every Pi session. What it
holds them to, and what it only asks of them, is in [Guardrails](guardrails.md).

Next: [make your first grid](first-grid.md).
