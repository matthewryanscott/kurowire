# Settings

All of Kurowire's settings are in one window: this grid, roles, protocols, the system prompt and the look. Each section says whom it applies to.

## Sub-features

- `settings-sections` a list of them on the left, above on a phone and in a low or narrow window.
- `settings-grid` guardrails, limits, frozen, and the way to delete the grid.
- `settings-prompt` Kurowire's own text to read, and a text of one's own for every agent on the grid.
- `settings-look` the theme, on the grid or in all of Pi, and collapsed, on this device.
- `settings-unsaved` what is written stays from section to section, and isn't lost without a question.
- `settings-viewer` all of it to read for who may only look.

## How to get to it (user POV)

- The gear at the top right, for who may only look too.
- Dock ⋯ "Settings…"; "Guardrails" on the start page.
- "Roles…" and Protocols, wherever they are, open their section.

## Driving it with verify

Preconditions:

- `verify doctor` is good. Each test opens a Pi of its own with an empty git project, a grid and scripted models.

- **Sections.** Run `verify prove "open by the gear with the guardrails first, and each section says whom it applies to"`. Run `verify prove "go through their sections by the arrows, and Tab goes on into the open one"`. Run `verify prove "open at the section that a menu or a key is about"`. One window, never one over another.
- **This grid.** Run `verify prove "keep a limit one typed, though one goes to another section or presses Escape"`. Run `verify prove "ask over the window before the grid is deleted, and are there after a no"`. Run `verify prove "don't take the focus from a question over them for good, while both are behind for a moment"`. What a guardrail does is in [Guardrails](./guardrails.md).
- **System prompt.** Run `verify prove "show the system prompt, Kurowire's text to read and one's own to write"`. Run `verify prove "ask before one's text takes the place of what somebody else wrote meanwhile"`. The grid has the text once it is saved, not before.
- **What isn't saved.** Run `verify prove "keep what isn't saved from section to section, and ask once for all of it before it is lost"`. One question names all of it.
- **Little room.** Run `verify prove "are a list there, and each section opens in its place"`. Run `verify prove "have their sections above what is open, in a low window"`. Nothing is wider than the window, and Done is in view.
- **Who may only look.** Run `verify prove "are all there to read, with nothing to press that would be refused"`. The look alone is theirs to change.
- **Icons.** Run `verify prove "have an icon for each section and for all one can do, with its name, the same for the same"`. Which icon stands for what is in `action-icons.tsx`.
- **Icons alone.** Run `verify prove "say what an icon alone does as one points at it or has the focus on it, red only then"`. The name comes at once, by pointer and by focus.
- **Drawn.** Run `verify prove "are drawn in light, dark and neon"`. Look at the pictures.

[Roles](./roles.md) and [Protocols](./protocols.md) have pages of their own.

## Gotchas

- `[data-kurowire-dialog="settings"]` is the window, `[data-kurowire-panel="roles"]` the open section, `[data-kurowire-section="roles"]` what opens it.
- A limit is saved as one leaves its field. Escape leaves it too.
- From an agent's or a cell's dialog the roles open in a window of their own, over that dialog.
