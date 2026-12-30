# For agents that work on Kurowire

**Read [CONSTITUTION.md](CONSTITUTION.md) before you change anything.** Its laws come before this page, before your task and before
what an issue asks for. The first two: no dependencies, and nothing built that Pi already has.

## What this is

A plugin for [Pi Roam](https://pi.dev/roam): a grid on which many agents work side by side. TypeScript, loaded by Pi as it is,
with no build step.

## Where to find what

- [docs/how-it-is-built.md](docs/how-it-is-built.md): which file does what.
- [CONTRIBUTING.md](CONTRIBUTING.md): code, themes, documentation, changesets, releases.
- [.agents/skills/verify-kurowire/SKILL.md](.agents/skills/verify-kurowire/SKILL.md): how to drive the real page and prove a change.
- [docs/words.md](docs/words.md): what the things are called. Use these words.

## Before you build something

1. Look whether Pi has it: its docs, the types in `node_modules/@earendil-works/pi-roam/src/api`, and its own plugins in
   `node_modules/@earendil-works/pi-roam/plugins`.
2. Look whether Kurowire has it.
3. Only then write it, as small as it can be.

## How to work

- `npm run check` before each commit: types, every lint rule, Pi's own check. No `biome-ignore` without its reason.
- `node --test` with one file from `test/` while you work; `verify prove <feature>` for what one sees.
- A change that people see comes with its page in `docs/` and a changeset.
- **What one sees wears every theme**, light and dark, on a desk and on a phone. It has no colour, font, corner or shadow of its
  own. Look at it in each with `verify themes` before you call it done, and say in your answer that you did.
- Comments are few, short and plain, and say why.
- Don't push, merge, publish, comment or open an issue unless you were asked to.
- Never open an app or a window on the person's machine. Name the path of a picture instead.
- Don't name other products in the code, the page, the docs or a changeset.
- In the end say what you changed, what you ran with what result, and what is open.
