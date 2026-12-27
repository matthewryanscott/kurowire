# The website's visits

What https://www.kurowire.com counts, without a cookie and without losing a visit when the counter is away for a while.

## Sub-features

- `visit-later` a visit made while the counter can't be reached arrives once it can, as it was.
- `visit-refused` one that is refused isn't sent again.
- `visit-room` a long outage ends the tries, and there is room for new ones.

## How to get to it (user POV)

- Open the website. Nothing of the plugin has a part in it.

## Driving it with verify

- **An outage.** Run `verify prove "a visit during an outage arrives later, once, as it was"`. Run `verify prove "a visit that is refused is not sent again"`. Run `verify prove "a long outage ends the tries, and there is room again"`.

## Gotchas

- The counter runs elsewhere: these tests put one of their own in its place, and don't show that the real one answers.
