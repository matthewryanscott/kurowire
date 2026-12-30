---
"kurowire": minor
---

**Looking at the grid no longer starts anybody.** Pi runs a process for each agent whose conversation is shown, and a card showed it: with 15 agents at rest, opening the grid started all 15, with 2 GB of memory. Now it starts none. A card of an agent at rest has the end of its conversation as still text, looking just the same, and the files and steps in it open as before.

- **It wakes when you need it:** as you go to its field, open something in it or ask for what was said before. Its own conversation takes the place of the still one without a jump, with what you have begun to write and the caret where it was.
- **It goes back to sleep** soon after nobody is with it any more. Pi ends its process a few minutes later.
- **Once after this update** each agent is still started when you first look at it from near, to read what it said last. From then on it says so itself as it finishes.
- **A daemon can be switched off right after "Run now".** The press did nothing while its agent was still starting.
