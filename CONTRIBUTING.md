# Contributing

The rules that don't bend are in [CONSTITUTION.md](CONSTITUTION.md). Read it first: it is short, and a pull request is held to it.

```sh
npm ci
npm run hooks
```

The second line sets up the git hooks, once for each clone. They look for the Node version in `.nvmrc`: `nvm install` gets it.

## Code

- **Before a commit**, what is in it is formatted and linted. Then the types and Pi's own check of the plugin run. It takes a
  few seconds.
- **Every finished lint rule is on**, and those still in the making that find mistakes. `biome.jsonc` lists what is off, each
  with its reason. A rule that is wrong in one place gets a `biome-ignore` there, with the reason.
- **A file is about one thing**, in 600 lines at most, and a function in 100. What the page shows is in folders by what one
  sees, each with its own styles. [How it is built](docs/how-it-is-built.md)
- **`sure(value)`** is for what has to be there. In the plugin it stands where TypeScript's `!` would, and says so when it is
  wrong.
- **The tests** run on GitHub for each push. `npm test` runs them here, in some minutes.

## A theme

1. Copy one that is there, `themes/neon.ts` for example, and give it an id, a name, a line about it and its colours. The type
   `Theme` in `themes/theme.ts` says what each thing is for, and TypeScript what is missing. `tints` are for notes: eight that
   can be told apart, of which `tint.note` says how much is in the paper.
2. Name it in `themes/drafts.ts`. Nobody is offered it yet, but the tests hold it to the same as the others:
   `node --test test/themes.test.ts test/phone-colours.test.ts` says which letters can't be read on which ground, on a desk and
   on a phone.
3. Look at it: `.agents/skills/verify-kurowire/verify themes <id>` draws the same grid in it on a desk and on a phone, with its
   sheets, questions and settings, and lays the pictures side by side.
4. One that is dark by night and light by day gives its light one as `day`, as `themes/deep-field.ts` does. It goes by Pi then.
5. Move it to `themes/list.ts`. Settings, keys and menus have it from there.

What a theme can't say yet becomes one more line in `Theme`, given its variable in `themes/sheet.ts`, and read in the part's
stylesheet with Pi's own look as the fallback: `var(--kurowire-round-card, 14px)`. A stylesheet never names a theme.

**A new part wears every theme.** It has no colour, corner, shadow or letters of its own: they are Pi's variables or the
theme's. `test/worn.test.ts` finds one that has, and names the few that may, with why. `verify themes loud` draws a made-up theme
in which all that can be said is as loud as it gets, and lists what keeps its usual look in it.

## Documentation

The pages are in `docs/`, one for each thing. They are the documentation on GitHub, in the plugin's folder and at
www.kurowire.com/docs.

- **A change that a person can see comes with its page**, in the same branch. A fix that makes a page wrong corrects the page.
- **Each feature page ends with "How it uses Pi"**: what comes from Pi, what Kurowire adds, and what is left without it.
- **`node --test test/docs.test.ts`, as `npm test` runs it, fails** while a command with its keys, a tool of the agents', a
  setting or a theme is on no page, or a page lists one that is gone. `verify doctor` says the same. **No release is made while
  it fails.**
- **The changelog's page is `CHANGELOG.md`.** Nobody writes it a second time.
- **Pictures** are `docs/media/<name>.webp`. `site/build.sh` makes them from `site/footage/still-<name>.png`, so a new shot takes
  the place of the old one.
- **An article** goes in `docs/articles/`, with a `date` and `draft: true`. It is online once that line is gone.

To see them, on a Node that isn't the one of Pi's app:

```sh
cd site/docs
npm ci
npm run dev                    # while you write
npm run build                  # into dist/. A link that leads nowhere fails it
npm run build -- --preview     # with the drafts
```

`site/docs` is a package of its own. Nothing in it is a dependency of the plugin or goes to npm. A new page also goes into the
sidebar, in `site/docs/blume.config.ts`; the build says so if it doesn't.

## Changesets

A change that users will notice comes with a changeset:

```sh
npx changeset
```

It asks how big the change is and what to say about it, and writes a file in `.changeset` to commit along. Its words go into
the changelog as they are, so write them for the people who use Kurowire. For a change in the plugin's files that nobody will
notice, `npx changeset --empty` says so. A push that has neither is refused.

## Releases

Before anything goes out, on the state that is to go out and in this order:

1. **Live.** Somebody who built none of it tries what is new, on a desk and at a phone's size, and goes over the verification
   skill.
2. **Every theme.** `verify themes` draws each look on a desk and on a phone, `verify themes loud` one in which nothing may look
   as usual. Somebody looks at the pictures of whatever is new, in every look. A test can't tell whether it is beautiful.
3. **Everything.** `verify prove all` on the Pi this is built with and, by `--installed`, on the one of Pi's app; `verify
   coverage`, which has to end in "0 without one"; `verify webkit`; `verify upgrade`.
4. **The maintainer** has it in their own Pi, and says so.

```sh
npm run release:version
```

This takes all changesets, picks the next version, and writes it into `package.json`, `plugin.json`, the changelog, the
README and the site. The site's films are not in git: where they are missing, it leaves the site alone and says so.
Read the changelog, commit, and push. Then:

```sh
gh release create v1.2.3 --title "Kurowire 1.2.3" --notes "…"
```

GitHub checks that release, runs the tests and puts it on npm.

The website carries the documentation with it: `npm run build` in `site/docs`, then `fly deploy` in `site`.
