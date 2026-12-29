# The documentation

The pages in `docs/`, which are www.kurowire.com/docs too, say what there is: each command, tool, setting and theme.

## Sub-features

- `docs-whole` nothing there is lacks its page, and no page lists what isn't there.
- `docs-links` no link leads nowhere.
- `docs-laws` the first two laws of CONSTITUTION.md hold: no dependencies, and of Pi only what it offers.
- `docs-site` the pages as the website serves them, with search, on a phone, and as Markdown.

## How to get to it (user POV)

- "Docs" on the website, above and at its foot.
- The files in `docs/`, on GitHub or in the plugin's folder.

## Driving it with verify

- **Whole.** Run `verify prove "every command, tool, setting and theme is on its page of the documentation, and nothing that isn't there"`. `verify doctor` says the same, by name.
- **Laws.** Run `verify prove "needs Pi Roam and nothing else"`, `verify prove "imports only what Pi offers for plugins, Node and its own files"` and `verify prove "would see one that isn't allowed, however it is written"`.
- **Built.** Run `npm ci && npm run build` in `site/docs`, on a Node that isn't the one of Pi's app. It fails at a link or a heading that isn't there. `npm run dev` there shows the pages while one writes.

## Gotchas

- What a sentence says isn't checked. After a change, read the page of its feature.
- The changelog's page is `CHANGELOG.md`. An article with `draft: true` is in no build but one with `--preview`.
- Pi's own Node loads no libraries but its own, so Blume doesn't run on it.
