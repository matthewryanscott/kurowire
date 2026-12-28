# The Kurowire guide

Everything on the grid and what it does. New here? Start with the [README](../README.md).

The grid has no edges and no order of its own. Where something stands is up to you, and it stays there. Zoom out and every
card says in large letters how it does. Zoom in and it is a conversation again.

## Start

In a project: **New → Kurowire grid**. A grid is never in a session: its agents are sessions, and a session holds no others.
There are three ways in, and you can mix them:

- **Write to an operator**, an agent that can spawn others. Ask it to do something by itself, or put a crew together with
  it ("add someone for security, on a small model").
- **Start from a protocol.** Eight come with Kurowire as examples. Change anything once it is on the grid.
- **Spawn agents yourself** and connect them by hand.

A session you have already can go on a grid too, with all that was said in it: [Put a session on a grid](#put-a-session-on-a-grid).

Save an arrangement you want to use again as a protocol, or ask the operator to. Every grid offers it from then on.

## Use what helps

Everything below is a tool. None of it is required, and none of it is the way to work. One agent with a daemon is a fine
grid, and so are thirty agents in six worktrees.

How an agent behaves comes from its **role**, and from what you ask of it. Kurowire tells each agent who it is,
whom it reaches and what the tools do. It doesn't tell it what to do with them. Eight roles come with it, such as Builder
or Reviewer: take one, change what it says, or [write your own](#roles).

**Operator** is an ability, not a role: such an agent can spawn others and arrange the grid. Give it a role to say what it
should do with that. **Lead** is one for an agent that hands out work and brings the answers together. **Judge** in "Two
attempts" compares two results, and **Watch** in "Night watch" spawns nobody unless something broke and you say so.

Any Pi session with Editor in the project can start one too: "Start a Kurowire grid from build-review and have it do …".

## The words

| Word | What it is |
| --- | --- |
| **Grid** | The surface your agents are on. It has no edges, and a project can have several. |
| **Agent** | A card with a session of its own. Its role says how it behaves. |
| **Role** | A name and what it says: what an agent does, and how it goes about it. It counts in one project, or in all of them. |
| **Operator** | An agent that can spawn others and arrange the grid: add uplinks, make cells, open and close sectors, and merge them if you let it. It reaches every agent. What it does with that is up to its role. Its card is teal, in neon magenta. |
| **Uplink** | Lets two agents, in any sectors, give each other tasks and messages. Without one they have no contact, unless they are in one cell or one is an operator. |
| **Task** | Work one agent gives another. The final answer goes back by itself; several can come back together. |
| **Sector** | Another grid in the same project. It can have a **git worktree**, a branch in a folder beside the project, so agents there change nothing of yours until you merge. Or it shares the project's folder. |
| **Core** | The sector that is the project itself. |
| **Merge** | A sector's branch goes into the project's current branch, on this machine: by you, or by an operator you let. |
| **Cell** | A group of agents in one card. They all reach each other and whoever leads them, and can be given a task as one. Nobody in one spawns agents. |
| **Note** | The project's memory: context, a roadmap, tasks, ideas, decisions. A Markdown document that you and your agents write in, for as long as the project runs. It is visible to linked agents, to the whole grid or to every project. |
| **Protocol** | A saved arrangement: agents with their roles and models, cells, notes and uplinks. Every grid offers it. Eight come with Kurowire as examples, which you can change and delete. |
| **Daemon** | A prompt sent to an agent by the clock, while Pi runs. A turn that was due while Pi was off or the grid frozen is missed, and one is skipped while the agent is busy; the list of daemons says which. |
| **Freeze** | Holds everything the agents send each other. The **kill switch** ends their runs. |

## Guardrails

Agents can take work as far as a merged branch or a pull request. What they may do without you is set for each grid, in its
**Settings → This grid**, behind the gear at the top right:

| Guardrail | From the start |
| --- | --- |
| Operators may spawn agents | On |
| Most agents on the grid | No limit |
| Operators may merge sectors | Off: only you can |
| Agents may push, and open pull requests | Off: they are told to leave it to you |
| Agents may edit global notes | Off: they read them, and only you edit them |
| Most messages an hour between agents | No limit |

**Settings → System prompt** has what every agent on the grid reads, three texts in this order: Kurowire's own, which you can
read and nobody can change; its role; and yours, a text you write for all agents on this grid. They read yours from their
next step. It is a request like any other of yours: tools, limits and guardrails stay as they are. Empty it to take
it back. Protocols don't carry it, and no agent can change it.

An operator stops an agent only if it spawned it, or if nobody else waits for what it is on: work the operator gave, however
far that was passed on. It never stops one at something you asked it for. That is yours until it is answered: while the agent
works on it, while a subagent does or another agent it passed it on to, and once their answer is back. A stop ends that one
run: what waits for the agent stays and is read next, and whoever waits for what it was stopped at is told. An operator can't
dismiss an agent with work under way that isn't its own to end either, or close its sector. Tasks a dismissed agent had given
are taken back, and an operator takes back only tasks it gave itself. You can stop any agent and take back any task.

Whatever is set, you can open any agent and write to it, stop one, freeze the grid or pull the kill switch. Kurowire holds
to these itself, but an agent also has a shell, as in any Pi session: whether it pushes is an instruction, not a sandbox.

## Settings

The gear at the top right, or **⋯ → Settings…**, opens all of them in one window. **Roles…** and **Protocols…** open it at theirs.

| Section | What is there | Whom it applies to |
| --- | --- | --- |
| **This grid** | Guardrails, limits, Frozen, Delete this grid… | This grid |
| **Roles** | [Every role](#roles), to make, edit, copy, move and delete | This project, or every project. Each role says which |
| **Protocols** | The saved crews, to put on the grid or to delete | Every project |
| **System prompt** | Kurowire's text to read, and yours to write | Every agent on this grid |
| **Look** | [The theme](#themes), in all of Pi or only on the grid, and every agent collapsed | Only you, on this device |

What you wrote and didn't save is still there when you come back from another section, and closing the window asks before it is
lost. Who may only look at the grid can read all of it and change only the look.

## The grid

- **Uplink:** drag from a dot on a card's edge to another card. Let go over empty space to spawn an agent, uplinked.
- **Move:** drag a card's head. It aligns with its neighbours; hold Alt to move freely. Drop it on a sector to move the
  agent there, or on a cell to join it.
- **Select:** drag over empty space, or Shift-click. **Look around:** scroll, hold Space and drag, or use the hand.
  Ctrl/⌘ and scroll, or pinch, to zoom.
- **Come to a sector:** it shows all of its agents, whoever came or moved since. A view you chose yourself stays as long as
  they are all in it, and if you had zoomed in on one card, you find that card again. Lost? Press the row of the sector you
  are in.
- **Read an uplink:** a line that moves is work under way (in some themes it pulses too), from who gave it to who does it. Click
  any uplink for what went over it, or to cut it. Those to other sectors stand below the card, by name: press one to go
  there, or **+3** to see the rest.
- **What asks first:** a press that takes anything off the grid, ends work under way, or reaches other projects. The question
  says by name what goes, what ends and what stays, and Escape or Cancel leaves all as it is. The keys start on Cancel, so a
  key pressed by accident, held or pressed twice, takes nothing off. Cutting an uplink, moving and tidying up are done at once,
  with an Undo. A name that ends in "…" opens something first and changes nothing by itself. Undo and redo ask too, where
  something leaves the grid by them.
- **Undo is the way back** for what you took off the grid. An agent comes back with its role, its uplinks, its rights as an
  operator and the cells it led. Tasks it had, its daemons and a run that ended don't. Put on again by hand it has none of
  that. Undo is there as long as the page is open.
- **Names:** agents call agents and cells by their names, so each name is on a grid once, whichever of the two has it. Type one
  that is taken, and the dialog says so before anything is saved. A cell nobody named, or one that comes with a protocol or
  back by Undo, gets one that is free. A grid from before may have two cells of one name: agents are told so when they use
  it, until you rename one.
- **Undo** beside a message takes back what that message says, whatever you did to others since. Once something else was done
  to the same card it goes, and ⌘Z goes back step by step. It takes a protocol off again, too.
- **When an answer comes:** as soon as the agent is done with the task, even when it goes straight on with the next one. An
  agent that gave part of it to others, or to a subagent, is done once it has read what came of that. Whoever gave a task
  also hears when the agent was stopped, or its run failed.
- **Several tasks for one agent:** it gets them one at a time, the next one once it does nothing else, so each has an answer
  of its own. Until then they wait on the grid, not in its conversation: the activity (**I**) lists them with those it is at.
  So does an answer the agent waits for, while it is at something else.
- **An agent you stopped** isn't started again by a task or an answer that waited for it. Whoever gave such a task is told; an
  answer is there for it when you have it work again.
- **Take a task back:** in the activity (**I**), after a question. An agent that hasn't started on it never sees it. One at
  work on it is told at its next step that nobody waits for the answer. It isn't stopped, so its other work goes on, and
  what it changed stays. Whoever gave the task is told too. There is no undo.

| Keys | |
| --- | --- |
| A, N, T, B | Spawn agent; add note; new sector; protocols |
| Enter, F, Esc | Write to the selected agent; open it large; close or clear |
| . | Next agent that needs you |
| / | Find an agent |
| [ ] | Previous and next sector |
| I | Activity |
| L, ⌘G, ⇧⌘G | Uplink the selection; make it a cell; dissolve |
| ⇧T, ⇧1, ⇧2, 0 | Tidy up; fit the sector; fit the selection; 100% |
| ⇧B | Back to where you looked before an operator moved your view |
| C, ⇧C | Collapse or open what is selected, or every agent |
| ⇧N | Between Pi's own look and the theme you had last |
| ⌘Z, ⇧⌘Z | Undo, redo |

Every key can be changed in Pi's own settings, and every command is in ⌘K under "Kurowire".
While you write in a card or a note, the keys are that field's: Undo and Select all too.

### What runs in the background

An agent can start something that takes hours, a build or a server, and end its turn. The agent is at rest then, what it
started isn't. You see it without anybody reporting it: a line with a square on the agent's card, open, collapsed or from
afar, with the name of the script, how long it has run and the last line it wrote. In a cell it is in the agent's row. The list
of sectors names it instead of "Nobody at work", the top right counts it ("2 in the background"), and so does the grid's row
in Pi's sidebar.

A run is over when the script you see is through, whatever it left behind. A server it started and left running is a run of its
own from then on. The helper Pi keeps its terminals with is none.

A press opens all of them: the whole command, its folder, the end of what it writes, **Stop…**, and **Don't count it** for a
server that is there to stay. What ended in the last day stands below. It says "ended", because from outside nobody can tell
how: open its output, or let the agent say. Those who may not read an agent's conversation see that something runs, not what.

When you stop, remove, merge or close, the question names what goes on in the background, with a switch to end it too. The
switch is on for the kill switch and where the folder goes with the sector.

Kurowire knows what runs from the machine itself, on macOS and Linux: what an agent's command left behind, and what runs in
the terminals of its session. It doesn't know of what was started before this version was in your Pi, or on another machine than
the project's.

While an agent works, its collapsed card says what it does this minute. Once a step has taken longer than a minute the card
says how long, so one that hangs is seen.

### When an agent asks you

An agent can ask you for a decision that is yours. Its card turns amber and the question stands at the end of the conversation, with
choices, the one the agent suggests, and what to look at first.

- **It stands at the end of the conversation** and scrolls with it, as the last message. Scroll up to read what was said
  before: you stay there, and **1 question ↓** leads back.
- **Answer** with a press, in your own words, or both. You can send some answers now: the rest stays open.
- **The light** marks what the agent would take. **All as suggested** fills in what the agent would take. Nothing goes out before you press Send.
- **Skip** tells the agent that no answer comes. That is neither a yes nor a no, and neither is silence.
- **By the keys:** **.** goes to the next agent that needs you. There a number picks, Enter goes on, a letter begins your own
  words, and ⌘Enter sends. Escape gives the keys back to the grid; what you filled in stays, on your other devices too.
- **Anywhere:** on the card, in the agent opened large, in a cell, in its session and in Pi's Inbox, on a phone too. Who may
  write to the agent may answer.

**What is Pi's, and what is Kurowire's.** The questions are Pi's own requests: Pi keeps them, and its **Inbox** is the list of
all that wait for you, from every grid and project, with their count. Kurowire puts the form on the card, turns the card
amber, and brings your answer to the agent.

A question the agent can go on without is one line until you open it. A task stays open while its agent waits for your answer.
To put something right after you sent it, write to the agent.

If you write to the agent instead of answering, the question stays open until the agent has read that. It then takes the
question back, or leaves it. **A question that ends without an answer** says why on the card, with what you had begun, until
you press OK: its agent took it back, its task was stopped or taken back, or its agent was dismissed. It leaves Pi's Inbox
too.

On a collapsed card, and on one seen from afar, press what the agent asks: the form opens beside the card.

**Kuro** is the face of every agent, and it shows how that one is doing:

<img src="kuro.svg" width="100%" alt="Kuro's seven faces. Eyes open: ready. Looking down: at work. Looking aside: waiting for another agent. Eyes wide and amber: needs you. Smiling, in green: has an answer you haven't seen. Eyes closed: done, or stopped. Crosses in red: failed.">

One that needs you hops until you come. Point at the card of one that sleeps, and it opens its eyes. Beside an agent's name
is the mark of who makes its model, such as Anthropic, OpenAI or Google.

What a card runs on and what it cost show in its composer's last row while you point at the card or write in it. Point at
the number on an operator's card to see whom a press would fold away: their cards and uplinks light up.

## Put a session on a grid

- **From the session:** in Pi's sidebar, its menu has **Put on a grid…**. Pick the grid, say its name, its role and whether
  it is an operator. Where its project has no grid yet, one is made for it.
- **From the grid:** right-click it, or **⋯** in the dock, and **Add something already here…**. It lists the project's sessions,
  and those of other projects as you search. Who is on a grid already isn't listed.

The dialog says what changes for the session before you do it, and refuses what can't be done before anything moves:

- **Its folder.** From its next step it works where its sector does: in the project's folder, or in the sector's worktree. A
  step it is on is finished where it began. What it changed before stays there. One on another machine comes to the project's.
- **Its project**, if the grid is in another one. The session moves there, and with that whoever has access to that project gets
  access to it. The dialog names who gets access and who loses it, and what the session can't reach any more. It takes the same
  rights as **Move to…** in Pi.
- **Whom it writes to.** On the grid it reaches the agents it has an uplink to, an operator all of them, and no other session.
- **Its name.** Another name you give it is its session's too. A title that is too long for a card, or a name somebody there has
  already, changes on the card alone.

You need Editor in the session. **A session is on one grid at a time**, of all the projects in this Pi: take it off one to put it
on another.

**Off the grid** a session works where it did before it came, and one that was made there in the project's folder. So it never
stays behind in the worktree of a sector that is closed later. Undo puts it back in its sector, or in Core where that sector is
closed by then. If it is at work, taking it off and putting it back ask first where that changes its folder.

It gets all of that back whichever way it leaves: taken off, archived with its sector or in Pi, or with the grid itself. In
Pi's Archive nothing can be done with a session, so one that is there has it a few seconds after you restore it.

**Undo** brings back whoever can come. It names those who can't, because they are on another grid by now or in another
project, and says why.

**Delete a grid** with **Settings → This grid → Delete this grid…**, which says first what becomes of everyone on it, or by its
menu in Pi's sidebar, which asks in Pi's own words. Its agents' sessions, its notes and its sectors' folders and branches stay.
There is no undo.

## Roles

A role is one thing: its name, such as Reviewer, and what it says. An agent has its role before it at every step, however long
it runs, while what is only said in the conversation is cut short in time. So what an agent should always hold to belongs in its
role.

- **Pick one** where you spawn or edit an agent: press the role, or write a few letters of it, then Enter. The arrow beside
  **Agent** in the dock and a new cell have the same list. It says what each role is for and where it is from.
- **Change it for one agent:** write in it right there. The line below says that only this agent has it so, and that the saved
  role stays as it is. **Back to the saved one** undoes that, and what you wrote can be brought back. It also says when the saved
  role was changed or deleted since. A name nobody saved is a role of that agent's own, and an empty field means no role: such an
  agent does what you ask of it.
- **Save it** with **Save as a role…** or **Save to the role…** below it: over a default it becomes a role of your own. **Manage roles…**, **⋯ → Roles…** and "Roles" in ⌘K
  open all of them, to make, edit, rename, copy, move and delete.

| Offered in | Which grids offer it | Who may change it |
| --- | --- | --- |
| **Project** | Those of one project. A new role starts here | Who has Editor in that project |
| **Global** | Every one, in every project | Who has Editor in Pi's Global place |
| **Defaults** | Every one, in every project: these come with Kurowire | Who has Editor in Pi's Global place |

- **Two of one name:** the nearest counts. A project's goes before a global one, and both before a default.
- **Defaults are only a suggestion.** They are small examples, folded below your own roles. Change one like any other:
  it says **Changed**, and **Set back to Kurowire's text** undoes that. Delete one, or all with **Delete all defaults…**. They
  stay deleted after an update and in every project, and after "all" new ones that an update brings don't show up either.
  **Bring the defaults back** has them again, as you had changed them. One you didn't change gets the better text of an update.
- **New agents start with this role** marks a role for that. It then stands in the dialog as you spawn an agent, where you can take
  another or none. A project has one, and all projects together have one; the project's goes first. With none marked, a new
  agent has no role. The first agent on an empty grid is an operator without one, and operators give the role they name.
- **An operator** is a switch where you spawn or edit an agent, not a role. **Operator, without a role** in the arrow beside
  **Agent** spawns one.
- **An agent gets a copy** as it is spawned. Editing, moving or deleting a role changes no agent there is. To give one the new
  text, edit it and press **Back to the saved one**.
- **What isn't saved** is marked **Not saved**, each new role you began too. Closing the window asks before any of it is lost, and
  their page in Pi has it when you come back to it in the same tab.
- **In a cell** nobody spawns agents, whatever their role.
- **Move one** with **Offered in**. A global role that is to be one project's asks first, because the others lose it.
- **Delete one**, and the last twenty of each place stand at the end of the list, where **Put it back** is.
- **Two people at one role:** who saves second is told that somebody saved meanwhile, and says which of the two holds.
- **Operators** can do all of that too, if you ask them: "make the reviewer stricter about tests, for every project". They may
  change what the person who made them an operator may change, a global role or a default too: the guardrail for global notes doesn't hold
  for roles. The role then says which operator changed it and for whom, and
  **Show what it was before** has your words again, to be saved.
- **Put on a grid…** offers the roles of the grid's project. Protocols keep the roles they were saved with.

A project's roles are its "Roles" in Pi's sidebar, and the global ones are in "Kurowire library". Deleting "Roles" there deletes
all of that project's, for good.

## Protocols

- **Save one:** arrange a crew, then **Save this sector as one…** in **Settings → Protocols**, or **⋯ → Save as protocol…**.
- **Rename…** changes its name and what it is for. To change who is in it, put it on a grid, change it there and save it under
  the same name. That asks before it replaces the one that is there.
- **Delete…** takes it from every grid's list. What came from it stays where it is.
- **The defaults** are eight small examples, folded below your own. They are renamed, replaced and deleted like yours, one by one
  or all at once, and stay deleted after an update. **Set back…** undoes what you changed in one, and **Bring the defaults
  back** has the deleted ones again.

## Cells

A cell is one card for a group of agents: a row for each, with its face, whose model it is, what it was asked for, how it
does and for how long. The line through the rows sparks when two of them talk. At the foot: what all of it cost, how long the
work took, a note it reads, with the others behind "+2", and three buttons: a new agent, its notes, and a task for it.

- **Make one:** right-click the grid, **New cell…**. Say what it is for, who leads it, which roles to spawn in it and which
  notes it reads, or leave any of that out. Or select agents and press ⌘G; an operator among them leads it.
- **Give it a task:** press Enter with it selected. One of the agents answers for all. They can talk it over or split it
  among them, and don't have to. **Tell everyone** sends the same words to each.
- **Read one of them:** press its row. Its conversation opens beside the rows; press again, or C, to close it.
- **In and out:** drop a card on a cell to join it, drag a row out to leave. Drop a note on it and all of it reads and edits
  that note; drop an operator on it and that one leads it.
- **Who leads it** reaches every agent in it, and each of them reaches who leads. An operator can make a cell, give it a
  goal, notes and tasks, and spawn agents into it. Nobody in a cell spawns agents, in it or outside.

## Operators and the layout

An operator can read where everything in a sector stands and arrange it: "put Ann right of Bob", "line the reviewers up in a
row", "tidy up Core". It can say where a new agent, cell or note goes and how large it is. It can also show you something:
"show me who works on the login".

- **You can take it back.** The grid says who arranged what, with an **Undo** for all that the operator did at one go. **⌘Z**
  undoes it like a step of your own. What it arranged while you were away is there to undo when you come back. A card you have moved
  since stays where you put it.
- **It moves your view only while you wait for it:** when the last thing you touched was its own card, as after you wrote to
  it, and nothing else is open. Otherwise it offers: press **Show** when you like.
- **You keep the caret.** Whatever you type next goes where you were writing, and takes you back there. **Back** and **⇧B**
  do that too, until you go to another sector yourself.
- **What it knows of your view** is what you see on the grid at the moment it asks: the sector, the part of it and how close.
  Nothing of that is kept. If several people have the grid open, it reaches each of them.

## Notes

A note is a Markdown document of the project. You write in it on the grid, and agents read and edit it with Pi's own document
tools, all at the same time. The tag beside its name says which agents are told that it exists:

| Visible to | Which agents | For example |
| --- | --- | --- |
| **Global** | Every agent on every grid, in any project. They read it, you edit it | A house style, your accounts and servers, how you like to work |
| **Grid** | Every agent on this grid, in all its sectors | A roadmap, tasks, decisions |
| **Linked** | Agents with an uplink to it, or whose cell has one, and operators | A draft, the notes of one investigation |

- **Change it:** press the tag, or right-click the note. Agents are told from their next step. A new note is for the whole
  grid, one you make from a cell's menu for that cell.
- **How large it is:** one an agent adds is as large as its text needs, wider for a table or for code. What is longer than a
  card scrolls. As agents write more in it, it grows as far as there is room around it. Drag its corner, and it stays the
  size you gave it; undo that, and it grows again. An agent can choose a size too.
- **A global note** lives in Pi's own Global place, so it also stands at the top of Pi's sidebar. Another grid can show it:
  **N** lists the global notes that aren't there yet. Agents see them whether or not a grid shows them.
- **Back to one grid:** its document moves back into this project. If grids of other projects show it, Kurowire asks first,
  because they lose it.
- **One the project has already:** an operator can put a document, a board or a widget on the grid too, if you can open it, give
  a note another name and take it off again.
- **Who may choose:** making a note global is for a person who may put things in Pi's Global place. An operator can choose
  between Grid and Linked.
- **Who may edit:** every agent that sees a note can edit it, but not a global one. What stands there holds in every project,
  so it is yours to change. **Settings → This grid → Agents may edit global notes** lets the agents of that one grid do it
  too. Everybody else's edits are refused, those of sessions on no grid as well.
- **Delete it:** right-click the note, **Delete note…**. Its document goes too, for everyone and from every grid, and Pi can't bring
  it back. It asks first and says where else the note is shown. **Take off the grid…** only removes the card. You can delete what
  Pi lets you delete where it lives. An operator can do it if you ask, on its own grid; a global note only where you allow
  agents to edit those. The activity, under **Everything**, says who deleted what.
- An uplink to a note that everyone sees changes nothing about who sees it. It tells that agent that the note is meant for it.

An agent is told a note's name, not its text: it opens what it needs. To keep a global note out of one project, use **Hide**
in that project's Settings in Pi.

## Collapsed cards

A card you don't need to read can show the job instead of the conversation: how the agent does in one word, what it was
asked for with the tools it uses for it, what it cost and how long it takes, as it happens. Nothing it
says is on it; what runs right now is where you point at that word. An operator's card also counts the agents it leads: a
press on the number folds them away behind it, and shows them again. The button on a card's head collapses it, **C** every
card selected. **⇧C**, the button by the zoom, or **Settings → Look → Collapse every agent**
make it how all agents start, those here now and every new one; any card still opens by itself. A double click opens the
conversation large without opening the card. It is yours alone, kept on your device. Zoomed out, every card shows the same
in letters that can still be read.

## In Pi's sidebar

A grid is a folder there. Its chevron opens its sectors, each with its cells and agents (operators first, in colour), and
its notes. A press on an agent, a cell or a sector shows it on the grid; an agent's menu has **Open its session**. The
**+** on a sector's or a cell's line puts a new agent in it, one nobody is in too. The project's own list keeps to its
grids and to sessions on no grid. A folded grid shows how many agents are on it, and a mark when one works, failed or
answered something you haven't seen. The rows are Pi's own, menu and all; a pinned agent moves to Pinned, as anywhere in
Pi, and opens its session there.

## Themes

**Settings → Look** shows each theme on a small piece of grid. The one you pick is on at once, in all of Pi: the grid, the
sidebar, the inbox, Pi's own settings, sessions and notes on pages of their own. **Only the grid** keeps it to the grid and its
dialogs.

- **Pi's own** is the one you start with.
- **Neon** is a dark grid with sharp edges and uplinks that glow.
- **Deep Field** is quiet greys and one violet blue. It is light or dark as Pi is, unless you hold it at one.
- **Flight Plan** is a chart on warm paper, with work drawn in magenta.

While Neon or Flight Plan is in all of Pi, Pi is as dark or light as the theme, whatever its own setting says, and has that back
afterwards. The bar of Pi's Mac app keeps its colour.

**⇧N** goes between Pi's own look and the theme you had last. **⋯ → Theme…** and Pi's command menu open the choice. All of it is
yours alone, on this device.

## Sectors and git worktrees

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

- A sector's folder is beside the project, in `.kurowire/<project>/<branch>`. What git ignores (dependencies, `.env`) is
  copied there so it runs at once; build outputs are not. **Agents there can read what is in `.env`.**
- The list of sectors says what goes on in each, from what its agents do: a ring and who works, on which task; whom they wait
  for; who needs you, before both. Below that is what an agent last reported. While that is true it says so ("Ready to
  review"). Once work has begun again it is only what was said "Last:", also when that work is over. "Blocked" stays until
  who said so goes on, or somebody reports anew. A sector folded in Pi's sidebar has its mark too.
- A merge is refused, changing nothing, while either side has uncommitted work or it would conflict.
- **Merge…** shows what would be merged, and merges nothing until you say so there. It looks at git anew first, and its
  button is off until it has. It also closes the sector unless you
  switch that off, and names whose sessions go to the archive with it.
- Moving an agent at work to a sector with another folder asks first: it goes on there from its next step.
- Closing a sector deletes its folder and branch and archives its agents, who work outside it once you restore them. Work that
  wasn't merged is kept in git under `refs/kurowire/closed/…`; `git branch rescued <that ref>` brings it back.
- You and operators can give a sector another name. Its branch and folder keep theirs, and Core stays Core.
- Operators may open and close sectors. Merging is yours, unless you allow it in **Settings → This grid**.

## Limits

- There is no limit on agents. Each one that works uses your model quota, so the settings have an optional limit on
  messages an hour.
- Agents in the same sector share its folder. Uplinks limit who talks to whom, not which files an agent can open.
- Sectors need git and macOS or Linux on the project's machine.

## For agents

An agent on a grid is told at each request who it is, where it works, whom it reaches and what the tools do. How to work is
left to its role and you, also by what you write for all of them in the settings. That comes in pieces, and only one that
changed is sent again. What each sector last
reported isn't told: an operator looks it up with `roster`. It has `assign_task`,
`message_agent`, `ask_person` for a decision that is yours (and `withdraw_question` in scripts), and `report_status`, the first two to a cell's name too; an operator also `spawn_agent` and `open_sector`,
and in scripts the rest under `pasevin__kurowire__grid`, each named in what it is told. Among them:

- **See:** `overview` and `tasks` show every uplink, cell, note, daemon and task, not only its own. `layout` says where things
  stand, and `views` what you see.
- **What it left running:** `background` gives it a better name, says how far it is or how it ended, and with `wake: true` has
  the agent told when it ends. It is seen without that.
- **Arrange:** `place`, `line_up` and `tidy`, by names or by numbers. `at` says where a new agent, cell or note goes. `show`
  moves your view.
- **Change:** `make_cell`, `change_sector`, `add_note`, `show_note` and `change_note`, for example. `bring_back` puts an agent
  it dismissed itself on the grid again as it was, unless you had that one back since.

An operator chooses the model and the effort of who it spawns (`model: "haiku 5.5", effort: "low"`) and may change both later.
Agents that aren't operators spawn nobody. An agent's own agent-to-agent messaging is switched off while it is on the grid.

## How it is built

A file is about one thing, and says in its first lines which.

- **What a grid is**: `contract.ts` and `shapes.ts`, with its rules in `board.ts` and `board/`, all of it pure.
- **Roles**: `roles/`, what counts where (`here.ts`), the box, the list and the window. `role-store.ts` keeps them,
  `ops/roles.ts` changes them.
- **On the server**: `server.ts` and `server/` answer each call. `ops/` does it, `git.ts` for sectors on git. `engine.ts` has
  agents go on, `ops/turns.ts` with their tasks and the answers to those they gave, and sends daemons. `runs/` finds what goes on
  behind the agents. `deliver.ts` puts the
  words, and `queue.ts` and `stands.ts` on a session's worker say them there and read what came of them. `store.ts` keeps it.
- **For the agents**: `briefing.ts` is what they are told, `worker.ts` and `tools/` are their tools. `lock.ts` guards global
  notes.
- **The grid on the page**: `grid-view.tsx` and `grid/`. On it stand `cards/` and `cells/`, each in short in `glance/`, with
  Kuro's face from `kuro.ts`. `links/` are the uplinks. `routing/` and `geometry.ts` find their way around the cards.
- **Around it**: `rail/` for the sectors, `controls/`, `dialogs/`, `settings/` and `roles/`, and `sidebar/` for the folders in Pi's sidebar. `stores/`
  has what moves without rendering.
- **Its look**: a stylesheet beside each part. What a theme may change there is a variable, `--kurowire-…`, with Pi's own look as
  its value where there is no theme. No part names a theme.
- **Icons**: `action-icons.tsx` says which one stands for what one does. Those that Pi hasn't are drawn in `icons.tsx`. Where one stands
  alone, in rows and for signs everybody knows, it is a `Sign` (`parts/sign.tsx`): its name comes as it is pointed at. What is the
  main thing to do, and what a question asks, keeps its words.
- **Themes**: `themes/`, a file for each. `theme.ts` says what one is made of, `sheet.ts` makes a stylesheet of it, and `look.ts`
  has the page wear it. [To add one](../CONTRIBUTING.md#a-theme)
- **Beside the plugin**: `test/`, `.agents/skills/verify-kurowire/` to drive the real page, and `site/` for the website
  (`fly deploy` in that folder).

How to run and check changes is in the [README](../README.md#work-on-it).
