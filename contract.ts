// Kurowire's two kinds. A grid (`pasevin.kurowire.grid`) holds agents, each a live session, in sectors (each a grid of its
// own, on a git worktree or in the project's folder), joined by uplinks (`link` in the code) and cells, with pinned
// things, tasks and daemons. A library (`pasevin.kurowire.library`) stands for the roles and protocols every grid offers,
// or for the roles of one project. What they are made of is in `shapes.ts`. Data only: every facet imports it.

import {
	admin,
	arr,
	bool,
	EpochMs,
	editor,
	int,
	KindName,
	lit,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	Server,
	Session,
	SessionId,
	str,
	ThingId,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InputAuthor, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { kurowirePlugin } from "./plugin.ts";
import { AskedId, OpenMatter } from "./questions/kept.ts";
import { RolesHere, Saving } from "./roles/kept.ts";
import { DeletedNote, NoteEnd, Overview, RoleChange, RoleSaved, SeenTask, ToldRole, WhichRole } from "./seen.ts";
import {
	Agent,
	Arranged,
	Arrangement,
	Asked,
	Beside,
	Brief,
	Cell,
	Coordinate,
	Daemon,
	DaemonRule,
	Desk,
	Extent,
	GitState,
	GlobalNote,
	Goal,
	Height,
	Hue,
	Id,
	Link,
	Look,
	ModelWish,
	Name,
	NoteScope,
	OwnWords,
	orNull,
	Pin,
	Protocol,
	ReportState,
	Role,
	Sector,
	Settings,
	ShowWish,
	Standing,
	Task,
	Traffic,
	Width,
	Words,
} from "./shapes.ts";

const NewAgent = {
	name: Name,
	role: opt(str({ max: 60 })),
	brief: opt(Brief),
	operator: opt(bool()),
	sector: opt(Id),
	cell: opt(Id),
	model: opt(ModelChoice),
	/** The model as an operator asks for it, in words. */
	wish: opt(ModelWish),
	/** Where its card goes; left out: a free spot. */
	x: opt(Coordinate),
	y: opt(Coordinate),
	beside: opt(Beside),
	w: opt(Width),
	h: opt(Height),
	linkTo: opt(arr(str(), { max: 200 })),
};

const Adopted = {
	session: SessionId,
	name: Name,
	/** Whether its session is called so too from then on. */
	rename: opt(bool()),
	role: opt(str({ max: 60 })),
	brief: opt(Brief),
	operator: opt(bool()),
	sector: opt(Id),
	x: opt(Coordinate),
	y: opt(Coordinate),
};

/** The grid's one view. */
export const GridView = kurowirePlugin.view("grid");

export const GridKind = kurowirePlugin.thing("grid", {
	version: 1,
	make: { atLeast: editor },
	// Its agents are sessions made beside it: a session holds none, so Pi neither offers nor makes a grid in one.
	appliesOnlyBelow: true,
	state: {
		agents: arr(Agent),
		pins: arr(Pin),
		/** The global notes, on this grid or not: every agent here sees them. */
		globals: arr(GlobalNote),
		cells: arr(Cell),
		sectors: arr(Sector),
		links: arr(Link),
		daemons: arr(Daemon),
		settings: Settings,
		/** What a person adds for every agent here. */
		ownWords: str(),
		tasks: arr(Task),
		traffic: arr(Traffic),
		/** The notes that were deleted, the last ones first. */
		deletedNotes: arr(DeletedNote),
		/** What agents here ask a person and isn't answered: whose, since when. The rest is with the agent (`Asking`). */
		questions: arr(OpenMatter),
		/** What operators arranged last: a person can take it back. */
		arranged: arr(Arranged),
		/** Who works in another folder than the project's once off the grid, where it did before it came. */
		homes: arr(obj({ id: SessionId, folder: str() })),
		/** The calling agent's own; `null` for one that isn't on the grid. */
		desk: union([Desk, nul()]),
	},
	events: {
		/** An operator asks what the page shows, or that it show something. */
		asked: Asked,
	},
	methods: {
		// What a person does, and an operator: the server checks which.
		addAgent: method(obj(NewAgent), obj({ id: SessionId })),
		updateAgent: method(
			obj({
				id: SessionId,
				name: opt(Name),
				role: opt(str({ max: 60 })),
				brief: opt(Brief),
				operator: opt(bool()),
				cell: opt(orNull(Id)),
				/** Where its card goes as it leaves a cell; left out: beside it. */
				x: opt(Coordinate),
				y: opt(Coordinate),
				/** What it runs on from its next step. */
				wish: opt(ModelWish),
			}),
		),
		/** Moves agents to another sector: their sessions work in its folder from their next step. */
		moveAgents: method(obj({ ids: arr(SessionId, { min: 1, max: 500 }), sector: Id })),
		/**
		 * Takes agents and pins off the grid; `archive` puts the agents' sessions away too. `works`: those that work in
		 * another folder from then on.
		 */
		remove: method(
			obj({ ids: arr(str(), { min: 1, max: 1000 }), archive: bool() }),
			obj({ works: arr(obj({ id: SessionId, folder: str() })) }),
		),
		link: method(obj({ a: str(), b: str() })),
		unlink: method(obj({ a: str(), b: str() })),
		/**
		 * Groups agents of one sector; with no members an empty cell, in `sector` at the spot given. An operator among
		 * them leads it instead of being in it. `notes`: pins it reads from the start.
		 */
		makeCell: method(
			obj({
				/** Left out: `Cell 1`, or the next of those that is free. */
				name: opt(Name),
				hue: opt(Hue),
				members: arr(SessionId, { max: 500 }),
				goal: opt(Goal),
				spawner: opt(SessionId),
				notes: opt(arr(Id, { max: 100 })),
				sector: opt(Id),
				x: opt(Coordinate),
				y: opt(Coordinate),
				beside: opt(Beside),
			}),
			obj({ id: Id }),
		),
		/** `spawner`: the operator that leads it from now on, uplinked to it. */
		updateCell: method(
			obj({ id: Id, name: opt(Name), hue: opt(Hue), goal: opt(Goal), spawner: opt(orNull(SessionId)) }),
		),
		dissolveCell: method(obj({ id: Id })),
		addNote: method(
			obj({
				name: Name,
				text: opt(str({ max: 200_000 })),
				sector: opt(Id),
				/** Left out: the whole grid. */
				scope: opt(NoteScope),
				x: opt(Coordinate),
				y: opt(Coordinate),
				beside: opt(Beside),
				/** Left out: as large as its text needs, and larger as agents write more in it. */
				w: opt(Width),
				h: opt(Height),
			}),
			obj({ id: Id, thing: ThingId }),
		),
		/** What goes with notes that are deleted, and which may not be: asked before `deleteNotes`. */
		noteEnds: method(obj({ ids: arr(str(), { min: 1, max: 1000 }) }), arr(NoteEnd)),
		/**
		 * Deletes what notes show, for everyone and for good, and takes it off every grid. `everywhere`: also where more
		 * than this grid's agents lose it; without that nothing is done then but to say so (`ends`).
		 */
		deleteNotes: method(
			obj({ ids: arr(str(), { min: 1, max: 1000 }), everywhere: bool() }),
			obj({ deleted: bool(), ends: arr(NoteEnd) }),
		),
		/**
		 * Says who sees a note. Making one global, or no longer, is a person's: its document moves to Pi's Global
		 * place, or back to this project, and with that leaves the grids of others. While there are such and `leave` isn't
		 * given nothing is done, and `others` says how many.
		 */
		setScope: method(obj({ id: Id, scope: NoteScope, leave: opt(bool()) }), obj({ others: int({ min: 0 }) })),
		openSector: method(
			obj({
				name: Name,
				kind: opt(oneOf("worktree", "shared")),
				branch: opt(str({ min: 1, max: 200 })),
				/** What the branch starts from; left out: the project's commit now. */
				base: opt(str({ min: 1, max: 200 })),
				/** Whether the project's uncommitted changes are copied too. */
				carry: opt(bool()),
				/** Whether a repository without a commit gets an empty first one. */
				seed: opt(bool()),
			}),
			Sector,
		),
		updateSector: method(obj({ id: Id, name: opt(Name), hue: opt(Hue) })),
		closeSector: method(
			obj({
				id: Id,
				/** Whether work that isn't merged is let go (a recovery ref keeps it). */ discard: opt(bool()),
			}),
			obj({ recovery: str() }),
		),
		mergeSector: method(
			obj({ id: Id, message: opt(str({ max: 5000 })), squash: opt(bool()), close: opt(bool()) }),
			obj({ commit: str(), into: str(), closed: bool() }),
		),
		commitSector: method(obj({ id: Id, message: str({ min: 1, max: 5000 }) }), obj({ commit: str() })),
		/** How the sectors stand (`sectors`: only these). */
		inspect: method(obj({ sectors: opt(arr(Id)) }), arr(GitState)),
		applyProtocol: method(
			obj({ protocol: Id, sector: opt(Id), x: opt(Coordinate), y: opt(Coordinate) }),
			/** All that was put on, by their ids on the grid. */
			obj({ agents: arr(obj({ id: SessionId, name: str() })), cells: arr(Id), notes: arr(Id) }),
		),
		/** Saves cards as a protocol for every grid; `ids` left out, for an operator: all of its sector. */
		saveProtocol: method(
			obj({
				name: Name,
				description: str({ max: 400 }),
				ids: opt(arr(str(), { min: 1, max: 1000 })),
				/** The one it takes the place of; without it a name that is taken is refused. */
				replaces: opt(Id),
			}),
			obj({ id: Id }),
		),
		putDaemon: method(
			obj({
				id: opt(Id),
				name: Name,
				prompt: Words,
				to: SessionId,
				rule: DaemonRule,
				on: opt(bool()),
				skipBusy: opt(bool()),
			}),
			obj({ id: Id }),
		),
		removeDaemon: method(obj({ id: Id })),
		runDaemon: method(obj({ id: Id })),
		takeBack: method(obj({ id: Id })),
		/**
		 * Ends the runs of agents, `ids` theirs or their cells'. `left`: whose run an operator may not end, and why
		 * (`ops/ending.ts`). `next`: the tasks that waited in their queues, which an operator's stop leaves there.
		 */
		stop: method(
			obj({ ids: arr(Id, { max: 1000 }) }),
			obj({
				stopped: arr(str()),
				left: arr(obj({ name: str(), why: str() })),
				next: arr(obj({ name: str(), task: str(), from: str() })),
			}),
		),

		// A person's alone.
		/** Puts a session of the project's on the grid: it works in its sector's folder from its next step. */
		adopt: method(obj(Adopted)),
		/** Refuses what `adopt` would, asked while the session is still in another project. */
		checkAdopt: method(obj({ session: SessionId, sector: opt(Id) })),
		/** Shows a thing of the project, or a global note; without a spot, in a free one. Once in a sector. */
		pin: method(
			obj({
				thing: ThingId,
				kind: KindName,
				name: str({ max: 200 }),
				sector: Id,
				scope: opt(NoteScope),
				x: opt(Coordinate),
				y: opt(Coordinate),
				w: Extent,
				h: Extent,
			}),
			obj({ id: Id }),
		),
		place: method(
			obj({
				/** `grows`: a note that is put back to the size it had before somebody sized it grows on by itself. */
				boxes: arr(
					obj({
						id: str(),
						x: Coordinate,
						y: Coordinate,
						w: opt(Extent),
						h: opt(Extent),
						grows: opt(bool()),
					}),
					{ min: 1, max: 1000 },
				),
			}),
		),
		/** Which open tasks end as a person stops agents `ids` now. */
		endedByStop: method(obj({ ids: arr(SessionId, { max: 500 }) }), arr(str())),
		/** Who of `ids` would work in another folder once off the grid, and in which. */
		foldersAfter: method(obj({ ids: arr(SessionId, { max: 500 }) }), arr(obj({ id: SessionId, folder: str() }))),
		/** Puts back what a removal took: sessions restored, cards and links as they were. */
		putBack: method(
			obj({
				agents: arr(Agent, { max: 500 }),
				pins: arr(Pin, { max: 500 }),
				links: arr(Link, { max: 5000 }),
				/** Cells dissolved, each with who was in it and is on the grid still. */
				cells: opt(arr(obj({ cell: Cell, members: arr(SessionId, { max: 500 }) }), { max: 100 })),
			}),
			/** Agents that can't come back, by the names they had, and why. */
			obj({ refused: arr(obj({ name: str(), why: str() })) }),
		),
		setSettings: method(
			obj({
				frozen: opt(bool()),
				operatorsSpawn: opt(bool()),
				maxAgents: opt(int({ min: 0, max: 10_000 })),
				operatorsMerge: opt(bool()),
				agentsPush: opt(bool()),
				agentsEditGlobals: opt(bool()),
				hourly: opt(int({ min: 0, max: 100_000 })),
			}),
		),
		/** What a page shows, once an operator asked for it (`asked`). */
		seen: method(obj({ asked: Id, look: Look })),
		// An operator's alone.
		/** All that stands in a sector. */
		standing: method(obj({ sector: Id }), arr(Standing)),
		/** Puts things in their places, for a person to take back; then what it was about, and `all` that stands there. */
		arrange: method(Arrangement, obj({ sector: Id, ids: arr(str()), all: arr(Standing) })),
		/** What the people see who have the grid open; with `show`, once it moved their view there or offered to. */
		look: method(obj({ show: opt(ShowWish) }), arr(Look)),
		/** A person's alone: no agent changes what every other one reads. Trimmed; `""`: nothing. */
		setOwnWords: method(obj({ text: OwnWords })),
		// An agent's alone.
		/** Starts an empty grid from a protocol or a plan of the agent's own, for an agent that may make sessions in its project itself. */
		begin: method(
			obj({ protocol: opt(Id), plan: opt(Protocol), task: opt(Words), call: str({ max: 150 }) }),
			obj({ agents: arr(obj({ id: SessionId, name: str() })), told: str() }),
		),
		/** Names agents anew, each by the name it has, for an agent that may make sessions in the grid's project. */
		rename: method(
			obj({
				names: arr(obj({ agent: Name, name: Name, role: opt(str({ max: 60 })) }), { min: 1, max: 200 }),
			}),
		),
		/** `to`: an agent, or a cell: all who are in it. */
		message: method(obj({ to: Id, text: Words, call: str({ max: 150 }) })),
		assign: method(
			obj({
				/** `to`: an agent, or a cell: one of it takes the task for all. */
				tasks: arr(obj({ to: Id, title: str({ min: 1, max: 200 }), details: Words }), { min: 1, max: 200 }),
				/** Whether the answers come back together, once all are there. */
				gather: bool(),
				call: str({ max: 150 }),
			}),
			obj({ tasks: arr(Id) }),
		),
		report: method(
			obj({ text: str({ min: 1, max: 160 }), state: ReportState, progress: opt(num({ min: 0, max: 1 })) }),
		),
		/** Notes that the caller asks a person so many `questions`, by the id of Pi's request that has them. */
		ask: method(obj({ id: AskedId, at: EpochMs, about: str(), waits: bool(), questions: int({ min: 1 }) })),
		/** Says that the caller has begun something else since it reported at `at`. */
		goOn: method(obj({ at: EpochMs })),
		/** What an agent it reaches does now, and its newest answer. */
		check: method(
			obj({ id: SessionId }),
			obj({ state: str(), answer: str(), waitingOn: arr(str()), model: str(), effort: str() }),
		),
		protocols: method(obj({}), arr(obj({ id: Id, name: str(), description: str() }))),
		/** The roles there are here for whoever asks, each in short; `names`: these, whole, by the names they have. */
		roles: method(obj({ names: opt(arr(str({ max: 60 }), { max: 200 })) }), arr(ToldRole)),
		// An operator's alone: a person has these on the page.
		/** Makes a role, changes one, or keeps it somewhere else, for the person it acts for. */
		saveRole: method(RoleChange, RoleSaved),
		/** Deletes a role; `instead`: whose role of that name counts from then on, `""`: there is none. */
		deleteRole: method(WhichRole, obj({ instead: str() })),
		/** The tasks of the grid, newest first, in short; `id`: this one, whole. */
		seeTasks: method(obj({ id: opt(Id) }), arr(SeenTask)),
		overview: method(obj({}), Overview),
		/** Changes what is given of a daemon; the rest stays, its clock too. */
		changeDaemon: method(
			obj({
				id: Id,
				name: opt(Name),
				prompt: opt(Words),
				to: opt(SessionId),
				rule: opt(DaemonRule),
				on: opt(bool()),
				skipBusy: opt(bool()),
			}),
		),
		/** Shows a thing of the project by its id alone: what it is, and whether it may be shown, the server finds out. */
		showThing: method(
			obj({
				thing: ThingId,
				sector: opt(Id),
				scope: opt(oneOf("linked", "grid")),
				x: opt(Coordinate),
				y: opt(Coordinate),
				beside: opt(Beside),
				w: opt(Width),
				h: opt(Height),
			}),
			obj({ id: Id }),
		),
		/** Gives a note another name, says who sees it, or both; nothing where one of them may not be. */
		changeNote: method(obj({ id: Id, name: opt(Name), scope: opt(oneOf("linked", "grid")) })),
		/** Brings back who was taken off the grid and archived, each by the name it had. */
		bringBack: method(
			obj({ names: arr(Name, { min: 1, max: 100 }) }),
			obj({ agents: arr(obj({ name: str(), sector: str() })) }),
		),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: [
				"agents",
				"pins",
				"globals",
				"cells",
				"sectors",
				"links",
				"daemons",
				"settings",
				"ownWords",
				"tasks",
				"traffic",
				"deletedNotes",
				"questions",
				"arranged",
				"homes",
				"inspect",
				"asked",
				"seen",
			],
			atLeast: viewer,
		},
		use: {
			label: messages.message("tickUse"),
			for: "agents",
			gives: [
				"desk",
				"begin",
				"rename",
				"message",
				"assign",
				"report",
				"ask",
				"goOn",
				"check",
				"standing",
				"arrange",
				"look",
				"protocols",
				"roles",
				"saveRole",
				"deleteRole",
				"inspect",
				"stop",
				"seeTasks",
				"overview",
				"changeDaemon",
				"showThing",
				"changeNote",
				"bringBack",
				"addAgent",
				"updateAgent",
				"moveAgents",
				"remove",
				"link",
				"unlink",
				"makeCell",
				"updateCell",
				"dissolveCell",
				"addNote",
				"setScope",
				"noteEnds",
				"deleteNotes",
				"openSector",
				"updateSector",
				"closeSector",
				"mergeSector",
				"commitSector",
				"applyProtocol",
				"saveProtocol",
				"putDaemon",
				"removeDaemon",
				"runDaemon",
				"takeBack",
			],
			atLeast: viewer,
		},
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: [
				"read",
				"addAgent",
				"updateAgent",
				"moveAgents",
				"remove",
				"link",
				"unlink",
				"makeCell",
				"updateCell",
				"dissolveCell",
				"addNote",
				"setScope",
				"noteEnds",
				"deleteNotes",
				"openSector",
				"updateSector",
				"closeSector",
				"mergeSector",
				"commitSector",
				"applyProtocol",
				"putDaemon",
				"removeDaemon",
				"runDaemon",
				"takeBack",
				"adopt",
				"checkAdopt",
				"pin",
				"place",
				"foldersAfter",
				"endedByStop",
				"putBack",
				"stop",
				"setSettings",
				"setOwnWords",
				"saveProtocol",
			],
			atLeast: editor,
		},
	},
});

/** The library's one view: what is saved there. */
export const LibraryView = kurowirePlugin.view("library");

/**
 * A library: Pi's own, with the protocols and roles every grid offers, or a project's, with the roles that count in it
 * alone. It says who may see and change them, by Pi's rights where it lives; the roles themselves are in `Roles`.
 */
export const LibraryKind = kurowirePlugin.thing("library", {
	version: 1,
	// A session is no place for one: what is in it wouldn't count for the grid the session is on.
	appliesOnlyBelow: true,
	state: {
		protocols: arr(Protocol),
		/** Whether any that comes with Kurowire was deleted. */
		away: bool(),
		/** Those saved here before 0.16, until they are brought to where roles are kept now (`server/roles.ts`). */
		oldRoles: arr(Role),
	},
	methods: {
		putProtocol: method(Protocol),
		removeProtocol: method(obj({ id: Id })),
		/** Deletes all that come with Kurowire; those a later version brings don't show up either. */
		removeDefaults: method(obj({})),
		bringDefaults: method(obj({})),
		clearOldRoles: method(obj({})),
	},
	ticks: {
		read: { label: messages.message("tickLibraryRead"), gives: ["protocols", "away"], atLeast: viewer },
		edit: {
			label: messages.message("tickLibraryEdit"),
			for: "people",
			gives: ["read", "putProtocol", "removeProtocol", "removeDefaults", "bringDefaults"],
			atLeast: editor,
		},
		bring: {
			label: messages.message("tickLibraryBring"),
			for: "people",
			gives: ["oldRoles", "clearOldRoles"],
			atLeast: admin,
		},
	},
	seed: { name: "Kurowire library", input: {} },
});

/** The roles that count at a place, for a person: a grid's project, or Global. What they may do is told and checked here. */
export const Roles = kurowirePlugin.remote("roles", {
	version: 1,
	params: { place: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { here: RolesHere },
	methods: {
		/** Saves a role; its id. */
		saveRole: method(Saving, obj({ id: Id })),
		/** Deletes a role. It can be put back for a while. */
		removeRole: method(obj({ id: Id, seen: opt(EpochMs) })),
		/** Puts back one that was deleted, as a person had left it; the name it has then. */
		putBackRole: method(obj({ id: Id }), obj({ name: str() })),
		/** Deletes all that come with Kurowire, for every project; those a later version brings don't show up either. */
		removeDefaults: method(obj({})),
		bringDefaults: method(obj({})),
	},
});

/** What stands around a change of a note by the agents of the calling session: whether they may, and what comes of it. */
export const NoteLock = kurowirePlugin.remote("note-lock", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	methods: {
		/** Why they may not change `thing`; `""`: they may, as far as Kurowire goes. */
		why: method(obj({ thing: str({ max: 200 }) }), str()),
		/** They changed what `thing` says: a note that shows it may need more room. */
		wrote: method(obj({ thing: str({ max: 200 }) })),
	},
});

/** Settles the calling session as it wakes, for one that left a grid and wasn't settled then (`ops/settling.ts`). */
export const Settling = kurowirePlugin.remote("settling", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	methods: { woke: method(obj({})) },
});

/** Which grid sessions are on, for a person: a session is on one at most, in whatever project. */
export const Whereabouts = kurowirePlugin.remote("whereabouts", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** Those of `sessions` that are on one, of the sessions the person has access to; `grid` is `""` where they may not see it. */
		of: method(
			obj({ sessions: arr(SessionId, { max: 1000 }) }),
			arr(obj({ session: SessionId, grid: str(), place: str() })),
		),
	},
});

/** How something said to an agent stands with it (`Stand` in `board/answers.ts`). */
const StandNow = union([
	obj({ kind: lit("waits") }),
	obj({ kind: lit("left"), reason: str() }),
	obj({ kind: lit("ended"), reason: str(), read: bool() }),
	obj({
		kind: lit("answered"),
		spans: arr(obj({ from: num(), to: union([num(), nul()]) })),
		words: str(),
		entry: int(),
	}),
]);

/** What goes on in a session, what waits to be read there, and what came of what was, for the server alone (`queue.ts`). */
export const Queue = kurowirePlugin.remote("queue", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		/** Takes what was said under `request` out before its agent reads it; `false`: it isn't there, or was read. */
		withdraw: method(obj({ request: str() }), bool()),
		/**
		 * Ends the run that began with entry `first`, if that is what goes on, and nothing else: what waits is read next,
		 * after `note`. Whether it did.
		 */
		stop: method(obj({ first: opt(int()), note: str({ min: 1, max: 2000 }) }), bool()),
		/** Which entry what was said under each of `requests` became; those that weren't read are left out. */
		read: method(obj({ requests: arr(str()) }), arr(obj({ request: str(), entry: int() }))),
		/**
		 * Says `text` to the agent as `author`, under `request`: once, however often it is asked. `alone`: in a run of its
		 * own, so that what the agent says to it is about nothing else, or in the one under way if that began before
		 * `since`. Else at its next step. `wakes`: also where its last run was stopped by a person.
		 *
		 * `said`: it has it now, or will without being asked again. `busy`: it does something else. `stopped`: nothing is
		 * said to it until it works again. `lost`: Pi doesn't know it by its request.
		 */
		say: method(
			obj({
				request: str({ min: 1, max: 200 }),
				author: InputAuthor,
				text: str({ min: 1 }),
				alone: bool(),
				since: union([num(), nul()]),
				wakes: bool(),
			}),
			oneOf("said", "busy", "stopped", "lost"),
		),
		/** How what was said under each of `requests` stands, all at one moment; those never said here are left out. */
		stands: method(obj({ requests: arr(str()) }), arr(obj({ request: str(), stand: StandNow }))),
	},
});
