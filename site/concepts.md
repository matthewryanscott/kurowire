> The concepts of Kurowire, a plugin for Pi Roam. This is https://www.kurowire.com/concepts as Markdown. The documentation has a page for each: https://www.kurowire.com/docs/llms.txt.

# Concepts.

All of these are tools, and none is required. How an agent behaves comes from its role.

### Agent

A Pi session with its own context, model and role. You can write the role yourself. [More](https://www.kurowire.com/docs/agents)

(Film) Kaito, whose role is Test doctor, is told to make the tests faster. It runs them and answers: from 41 seconds to 9.

### Operator

An agent that can spawn others. What it does with that is up to its role. [More](https://www.kurowire.com/docs/operators)

(Film) Nova spawns six agents around itself, then gives each of them a task.

### Uplink

A route between two agents. Tasks go out on it and results return. [More](https://www.kurowire.com/docs/tasks)

(Film) A line is drawn from Kaito to Iris. A task goes out on it in blue, and the answer comes back in green.

### Cell

A group whose agents all reach each other. You can give it a task as one. [More](https://www.kurowire.com/docs/cells)

(Film) Dex gets a task and shares it with Kaito and Iris in the same cell. A light runs along the line between the three.

### Sector

Another grid in the same project, with its own git worktree if you want one. [More](https://www.kurowire.com/docs/sectors)

(Film) Two sectors, Refunds and Gift cards, stand below the project’s own. Each shows how far it is until it is ready to review.

### Note

Shared memory in Markdown that you and your agents edit. Visible to linked agents, to the grid or to every project. [More](https://www.kurowire.com/docs/notes)

(Film) In a note with tasks a person adds one while Kaito ticks off another. Kaito’s name stands where it writes.

### Protocol

A saved arrangement of agents, roles and uplinks. [More](https://www.kurowire.com/docs/protocols)

(Film) The picture of a protocol is pressed, and its four agents stand on the grid with their lines.

### Daemon

A prompt on a schedule, such as a nightly check. [More](https://www.kurowire.com/docs/daemons)

(Film) Wren is to look at the shop every day at 02:00. Then it is 02:00, the prompt arrives by itself, and Wren answers that all is well.

## Ideas.

Arrangements to start from. You change what you like.

### Two attempts

Two agents do the same task in two git worktrees. You keep the better one.

(Film) Rook, a judge, is told to make search faster and to try it twice. Two sectors open, each shows how far it is, and both pass all tests. Rook puts them side by side: 12 lines and 40 ms, or 160 lines and 4 ms that can go stale. Which one do you keep?

### Second opinions

Three agents answer one question on their own. A fourth shows where they differ.

(Film) Echo, a moderator, is asked: Postgres or SQLite? The view moves out to three advisers who get the question at the same time, and back in on Echo when their answers are there. Two say SQLite, one says Postgres, and they differ on whether there will be a second server.

### Night watch

One agent wakes itself up, looks after something and writes down what changed.

(Film) Every night at two a daemon tells Sable to look at the shop. Three nights go by. Each time Sable adds a line to a note: orders that were stuck, a full disk, a card that was charged twice.

### Writers’ room

A writer, an editor and a fact checker work on one draft.

(Film) Quill writes a draft. Wren corrects a number in it, Lyra cuts the first sentence and the last. Their names stand where they write.

Four more come with it. [All eight protocols](https://www.kurowire.com/docs/protocols)

## Try it.

One agent on an empty grid is a good beginning. The rest comes when you need it.

[Get started](https://www.kurowire.com/#start) [Your first grid](https://www.kurowire.com/docs/first-grid)

[Source on GitHub](https://github.com/pasevin/kurowire) [Docs](https://www.kurowire.com/docs) [MIT license](https://github.com/pasevin/kurowire/blob/main/LICENSE) [For AI agents: llms.txt](https://www.kurowire.com/llms.txt)

Kurowire is an independent plugin for Pi Roam, not made or endorsed by Earendil. The project in the film is made up. Footage shows the app with scripted agents. The models on their cards are examples, and the marks belong to their makers.
