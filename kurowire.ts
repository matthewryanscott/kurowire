// What every part of the grid's page reads: the grid as held, the stores, and what a press may do. One context, its
// value the same while the grid is, so a card renders for its own changes alone.

import type { SessionId, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import type { Access } from "@earendil-works/pi-roam/v1/web";
import { createContext, type MouseEvent, type PointerEvent, useContext, useMemo, useSyncExternalStore } from "react";
import { folded } from "./board/names.ts";
import type { GridKind } from "./contract.ts";
import type { Point, Side } from "./geometry.ts";
import { isPartly } from "./glance/plans.ts";
import type { OpenMatter } from "./questions/kept.ts";
import type { RunBook } from "./runs/book.ts";
import type { Run } from "./runs/shape.ts";
import type {
	Agent,
	Arranged,
	Cell,
	Daemon,
	GitState,
	Group,
	Link,
	NoteScope,
	Pin,
	Protocol,
	Role,
	Sector,
	Settings,
	TaskLine,
	Tint,
	Traffic,
} from "./shapes.ts";
import type { AwakeStore } from "./stores/awake.ts";
import type { BodyStore } from "./stores/bodies.ts";
import type { BoxStore } from "./stores/boxes.ts";
import type { CameraStore } from "./stores/camera.ts";
import type { GlimpseStore } from "./stores/glimpses.ts";
import type { LiveStore } from "./stores/live.ts";
import { type NowStore, useNow } from "./stores/now.ts";
import { type Look, NEAR, type SightStore, useLookOf } from "./stores/sight.ts";
import { listenTo } from "./stores/signal.ts";
import type { StatusStore } from "./stores/statuses.ts";
import { OPERATOR, plainWords } from "./words.ts";

export type Edit = Access<typeof GridKind.contract, "edit">;
export type Read = Access<typeof GridKind.contract, "read">;

export interface Data {
	readonly agents: readonly Agent[];
	readonly pins: readonly Pin[];
	readonly groups: readonly Group[];
	readonly cells: readonly Cell[];
	readonly sectors: readonly Sector[];
	readonly links: readonly Link[];
	readonly daemons: readonly Daemon[];
	readonly settings: Settings;
	readonly tasks: readonly TaskLine[];
	/** What went between the agents last. */
	readonly traffic: readonly Traffic[];
	/** What agents here left running, and what of that ended lately. */
	readonly runs: readonly Run[];
	/** What agents here ask a person, and isn't answered. */
	readonly questions: readonly OpenMatter[];
	readonly arranged: readonly Arranged[];
	/** Who works in another folder than the project's once off the grid. */
	readonly homes: readonly { readonly id: SessionId; readonly folder: string }[];
}

/** What is asked before a step that takes something off the grid, or would end something under way. */
export type Question =
	/** `back`: what brings them back, where that isn't Undo: they go by an undo themselves. */
	| {
			readonly kind: "remove";
			readonly ids: readonly string[];
			readonly archive: boolean;
			readonly back?: "Redo";
			readonly goesBack?: boolean;
	  }
	/** Cells whose agents stay on the grid, in the words of `stay`. */
	| { readonly kind: "dissolve"; readonly ids: readonly string[]; readonly stay: string; readonly back?: "Redo" }
	| { readonly kind: "move"; readonly ids: readonly SessionId[]; readonly to: string }
	/** A note that is to be global, or a global one that would leave `others` grids of other projects. */
	| { readonly kind: "scope"; readonly id: string; readonly scope: NoteScope; readonly others: number }
	/** `agents`: those of `name` that are at work off the grid, and would change their folder. */
	| { readonly kind: "back"; readonly agents: readonly Agent[]; readonly name: string };

/** What Kurowire's settings are about, each on a page of its own. */
export type SettingsSection = "grid" | "roles" | "protocols" | "prompt" | "look";

/** What a conversation opened, and which. */
export interface Opened {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly piece: readonly string[];
	/** What was pressed for it: that has the focus again in the end. */
	readonly back: (() => HTMLElement | undefined) | undefined;
}

export type Dialog =
	| {
			readonly kind: "agent";
			readonly id?: SessionId;
			readonly at?: Point;
			readonly linkTo?: string;
			readonly role?: string;
			/** Whether it is an operator, without a role. */
			readonly operator?: boolean;
			/** The cell it joins. */
			readonly cell?: string;
	  }
	| { readonly kind: "note"; readonly at?: Point; readonly linkTo?: string }
	| { readonly kind: "sector" }
	| { readonly kind: "merge"; readonly sector: string }
	| { readonly kind: "close"; readonly sector: string }
	| { readonly kind: "takeBack"; readonly task: TaskLine }
	| { readonly kind: "stop"; readonly ids: readonly SessionId[] }
	/** What runs without its agent: of `of`, or all of it. */
	| { readonly kind: "runs"; readonly of?: readonly SessionId[] }
	/** `yes` does it. */
	| (Question & { readonly yes: () => void })
	/** Notes, with what they show. */
	| { readonly kind: "deleteNotes"; readonly ids: readonly string[] }
	/** What notes are to be on one card with. */
	| { readonly kind: "groupWith"; readonly ids: readonly string[] }
	| { readonly kind: "renameGroup"; readonly id: string }
	| { readonly kind: "renameSector"; readonly id: string }
	/** Notes and groups, as files. */
	| { readonly kind: "export"; readonly ids: readonly string[] }
	| { readonly kind: "saveProtocol" }
	| { readonly kind: "daemons"; readonly to?: SessionId }
	/** `at`: the section it opens at. `newRole`: at a new role of that name. */
	| { readonly kind: "settings"; readonly at?: SettingsSection; readonly newRole?: string }
	| { readonly kind: "write"; readonly ids: readonly SessionId[]; readonly cell?: string }
	| { readonly kind: "existing"; readonly at?: Point }
	| { readonly kind: "find" }
	/** What a conversation opened: a part of Pi's, at `piece` of it, or a thing. */
	| (Opened & { readonly kind: "part"; readonly part: string })
	| (Opened & { readonly kind: "thing"; readonly thing: ThingId })
	/** A cell to make, at `at`, or one there is. */
	| { readonly kind: "cell"; readonly id?: string; readonly at?: Point }
	| OnPhone;

/** What only a phone has: there everything but the map and a card comes up from below. */
type OnPhone =
	/** Whatever can be made, side by side; `at`: where on the grid it goes. */
	| { readonly kind: "new"; readonly part?: NewPart; readonly at?: Point }
	/** Who is here, to go to, or the sectors. */
	| { readonly kind: "where"; readonly part?: "here" | "sectors" }
	/** All else one does with the grid. */
	| { readonly kind: "more" }
	/** What one can do with an agent, a note, a group or a cell. */
	| { readonly kind: "card"; readonly id: string }
	/** All steps of an agent's plan. */
	| { readonly kind: "plan"; readonly id: SessionId }
	/** With whom somebody or something is linked. */
	| { readonly kind: "uplinks"; readonly id: string }
	/** Where agents, notes and groups are to go. */
	| { readonly kind: "toSector"; readonly ids: readonly string[] }
	/** Who is at work, and the ways to hold or to end that. */
	| { readonly kind: "running" }
	| { readonly kind: "activity" };
/** What can be made there. */
export type NewPart = "agent" | "note" | "cell" | "other";

export type Tool = "select" | "hand";

/** What a press on a card starts. */
export type Grab =
	| { readonly kind: "move"; readonly id: string }
	| { readonly kind: "size"; readonly id: string }
	| { readonly kind: "link"; readonly id: string; readonly side: Side }
	/** An agent's row, out of its cell. */
	| { readonly kind: "pull"; readonly id: SessionId }
	/** A note's row, up and down its group or out of it. */
	| { readonly kind: "take"; readonly id: string };

/** A session on its way to the grid; `from`: the place it moves from, where that isn't in the grid's project. */
export interface Coming {
	readonly session: SessionId;
	readonly name: string;
	readonly from: WorkspaceId | undefined;
}

/** What the grid does: one object for its life, each reading what is there when it is called. */
export interface Acts {
	readonly grab: (grab: Grab, event: PointerEvent) => void;
	readonly select: (ids: readonly string[], add?: boolean) => void;
	/** On a phone: from now on a tap picks a card, or lets go of it; `id`: with that one picked. */
	readonly pick: (id?: string) => void;
	readonly open: (dialog: Dialog) => void;
	readonly focus: (id: string | undefined) => void;
	/** Shows sector `id`, and `at` on it when given. */
	readonly show: (sector: string, at?: string) => void;
	/** Brings `agent` near, with the keys on what it asks. */
	readonly answer: (agent: Pick<Agent, "id" | "sector">) => void;
	/** Takes cards off the grid; asks first where that ends something for good, as `move` and `stop` do. */
	readonly remove: (ids: readonly string[], archive?: boolean) => void;
	/** Puts protocol `plan` in a sector, by `run`; its first agent, `undefined` where that was refused. */
	readonly putOn: (plan: Protocol, sector: string, run: Acts["run"]) => Promise<SessionId | undefined>;
	/**
	 * Puts sessions that are there already on the grid, each as it is called, with room around them, and shows them. Why none
	 * came; `undefined`: some did, and it was said who didn't.
	 */
	readonly putSessions: (
		coming: readonly Coming[],
		to: { readonly sector: string; readonly at: Point | undefined; readonly role: Role | undefined },
	) => Promise<string | undefined>;
	readonly link: (a: string, b: string) => void;
	readonly unlink: (a: string, b: string) => void;
	/** Says who sees note `id`; asks first where that concerns other projects. */
	readonly scope: (id: string, scope: NoteScope) => void;
	readonly move: (ids: readonly SessionId[], sector: string) => void;
	readonly cell: (ids: readonly SessionId[]) => void;
	readonly ungroup: (cell: string) => void;
	/** Puts notes on one card, in the order they are in; `into`: a group, or a note they join. */
	readonly groupNotes: (ids: readonly string[], into?: string) => void;
	/** Gives notes cards of their own again, beside their group. */
	readonly takeOutNotes: (ids: readonly string[]) => void;
	/** Moves note `id` up or down the list of its group. */
	readonly orderNote: (id: string, by: 1 | -1) => void;
	readonly ungroupNotes: (group: string) => void;
	readonly renameGroup: (group: string, name: string) => void;
	/** Moves notes, and groups with all in them, to another sector. */
	readonly moveNotes: (ids: readonly string[], sector: string) => void;
	/** Tints notes and groups; `undefined`: not at all. */
	readonly tint: (ids: readonly string[], tint: Tint | undefined) => void;
	/** Lets agents out of their cell, beside it. */
	readonly letOut: (ids: readonly SessionId[]) => void;
	readonly stop: (ids: readonly SessionId[]) => void;
	/** Holds what the agents send each other, or lets it go on. */
	readonly freeze: (frozen: boolean) => void;
	/** Runs a call on the grid, its refusal shown; whether it was done. */
	readonly run: (
		call: (edit: Edit, context: Parameters<Edit["link"]>[1]) => Promise<unknown>,
		done?: string,
	) => Promise<boolean>;
	/** Says it for a moment; `undo`: what its button, `act`, does. */
	readonly say: (text: string, undo?: () => void, act?: string) => void;
	/** Says it until it is closed. */
	readonly keep: (text: string) => void;
	/** Collapses cards to how their agents do, or opens them again. */
	readonly collapse: (ids: readonly string[], collapsed: boolean) => void;
	/** The same for every agent, new ones too. */
	readonly collapseAll: (collapsed: boolean) => void;
	/** Folds an operator's crew away behind its card, or shows it again. */
	readonly foldCrew: (operator: string, folded: boolean) => void;
	/** Lights up whom operator `id`'s card would fold away; `undefined`: nobody. */
	readonly hint: (id: string | undefined) => void;
	/** The keys came to card `id`: it is selected, and the view goes along. */
	readonly reach: (id: string) => void;
	/** Shows an agent's conversation in its cell, or none there. */
	readonly read: (cell: string, agent: string | undefined) => void;
	/** Puts the caret in agent `id`'s composer. */
	readonly write: (id: string) => void;
	/** Sends the person's own words to agents, as each one's composer would. */
	readonly tell: (ids: readonly SessionId[], text: string) => Promise<void>;
	/** A press in agent `id`'s card where its conversation isn't drawn yet: one on what comes there. */
	readonly pressUndrawn: (id: string, event: MouseEvent<HTMLElement>) => void;
	/** Reads the sectors' git state again. */
	readonly look: () => Promise<boolean>;
	/** Shows all of the sector, once what was just made is on it. */
	readonly fit: () => void;
	/** Shows all of the sector as it is. */
	readonly showAll: () => void;
	/** Puts the cards of the sector in order. */
	readonly tidy: () => void;
}

export interface Kurowire {
	readonly workspace: WorkspaceId;
	readonly grid: string;
	readonly data: Data;
	readonly mayEdit: boolean;
	readonly sector: string;
	readonly selected: ReadonlySet<string>;
	readonly hinted: ReadonlySet<string>;
	readonly git: ReadonlyMap<string, GitState>;
	readonly acts: Acts;
	readonly boxes: BoxStore;
	readonly camera: CameraStore;
	readonly statuses: StatusStore;
	readonly live: LiveStore;
	/** What each run is, and its last line. */
	readonly book: RunBook;
}

/** What the cards show of the grid now. */
export interface Now {
	readonly data: Data;
	readonly selected: ReadonlySet<string>;
	/** Who leads others, with everyone below it. */
	readonly crews: ReadonlyMap<string, readonly string[]>;
	/** Lit up: what a press would fold away. */
	readonly hinted: ReadonlySet<string>;
	/** Folded away behind who leads them. */
	readonly away: ReadonlySet<string>;
	/** The card the person writes in though they look elsewhere: it stays loaded, near and as it is. */
	readonly kept: string | undefined;
}

/** What stays the same while the grid is used: a card reads this and its own part of `now`, and renders for that alone. */
export type Still = Pick<
	Kurowire,
	"workspace" | "mayEdit" | "acts" | "boxes" | "camera" | "statuses" | "live" | "book"
> & {
	readonly now: NowStore<Now>;
	readonly bodies: BodyStore;
	readonly awake: AwakeStore;
	readonly sight: SightStore;
	readonly glimpses: GlimpseStore;
	/** The models offered here, for their names and how much they hold. */
	readonly models: readonly ProviderRows[] | undefined;
};
export const StillContext = createContext<Still | undefined>(undefined);

export function useStill(): Still {
	const still = useContext(StillContext);
	if (still === undefined) {
		throw new Error("kurowire: outside a grid");
	}
	return still;
}

/** What card `id` has on it. The one the person writes in is always whole, or its field would lose the caret. */
export function useLook(id: string): Look {
	const { now, sight } = useStill();
	const kept = useNow(now, (value) => value.kept === id);
	const look = useLookOf(sight, id);
	return kept ? NEAR : look;
}

export const KurowireContext = createContext<Kurowire | undefined>(undefined);

export function useKurowire(): Kurowire {
	const kurowire = useContext(KurowireContext);
	if (kurowire === undefined) {
		throw new Error("kurowire: outside a grid");
	}
	return kurowire;
}

export interface Doing {
	readonly tone: "working" | "waiting" | "needs" | "failed" | "stopped" | "answered" | "idle";
	readonly words: string;
}

/** What agent `id` does now, for its card: rendered again only when that changes. */
export function useDoing(id: string): Doing {
	const { now, statuses } = useStill();
	const subscribe = useMemo(() => listenTo([now, statuses.one(id)]), [now, statuses, id]);
	const said = useSyncExternalStore(subscribe, () => {
		const { tone, words } = doing({ data: now.value.data, statuses }, id);
		return `${tone} ${words}`;
	});
	return useMemo(() => {
		const at = said.indexOf(" ");
		return { tone: said.slice(0, at) as Doing["tone"], words: said.slice(at + 1) };
	}, [said]);
}

/** Whom agent `id` waits on: who has the tasks it gave. One in another cell answers for that cell. */
function waitedOn({ agents, cells, tasks }: Data, id: string): readonly string[] {
	const agentAt = (session: string) => agents.find((agent) => agent.id === session);
	const mine = agentAt(id)?.cell ?? null;
	const names = tasks
		.filter(({ state, from }) => state === "open" && from === id)
		.map(({ to }) => {
			const agent = agentAt(to);
			const cell = agent?.cell === mine ? undefined : cells.find((each) => each.id === agent?.cell);
			return cell?.name ?? agent?.name ?? "an agent";
		});
	return [...new Set(names)];
}

/** How long after a task was given one that rests has read it, its session woken for it. */
const READ_MS = 15_000;

/**
 * The task agent `id` is at, or the next one of an agent that rests. A task given to one at work waits until that is
 * done, and one that waits for a helper may be asked other things: `undefined` where it can't be known which it is at.
 */
export function taskOf({ data, statuses }: Pick<Kurowire, "data" | "statuses">, id: string): TaskLine | undefined {
	const { activity, answeredAt, begunAt, touchedAt } = statuses.of(id);
	const open = data.tasks.filter(({ state, to }) => state === "open" && to === id);
	// Whom it asked before it last answered, and still waited for then: a task it was at by then is open with that.
	const helpers = data.tasks.filter(
		({ from, at, endedAt }) => from === id && at <= answeredAt && (endedAt === null || endedAt >= answeredAt),
	);
	const isBack = helpers.every(({ endedAt }) => endedAt !== null && endedAt <= touchedAt);
	const isAt = ({ at }: TaskLine) => {
		if (activity !== "working" && activity !== "needs-you") {
			// What it answered while the grid is frozen is open still, and not to come.
			return at > answeredAt || helpers.some(({ endedAt }) => endedAt === null);
		}
		// What waited as it last answered, it reads next.
		return at <= answeredAt ? isBack && !data.settings.frozen : at <= begunAt && begunAt - at <= READ_MS;
	};
	return open
		.filter(isAt)
		.reduce<TaskLine | undefined>(
			(first, task) => (first === undefined || task.at < first.at ? task : first),
			undefined,
		);
}

/** The title of that task, on its card; `""`: none. */
export function useTask(id: string): string {
	const { now, statuses } = useStill();
	const subscribe = useMemo(() => listenTo([now, statuses.one(id)]), [now, statuses, id]);
	return useSyncExternalStore(subscribe, () => taskOf({ data: now.value.data, statuses }, id)?.title ?? "");
}

/** What an agent does now, in a word or two: its session's state, and what it waits for. */
export function doing({ data, statuses }: Pick<Kurowire, "data" | "statuses">, id: string): Doing {
	const { activity, answeredAt, asks, reason } = statuses.of(id);
	const task = taskOf({ data, statuses }, id);
	switch (activity) {
		case "working":
			return { tone: "working", words: task === undefined ? "Running" : plainWords(task.title) };
		case "needs-you":
			return { tone: "needs", words: "Needs you" };
		case "failed":
			return { tone: "failed", words: reason === "" ? "Failed" : `Failed: ${reason}` };
		case "stopped":
			return { tone: "stopped", words: "Stopped" };
		default:
			break;
	}
	if (data.questions.some(({ session, waits }) => session === id && waits)) {
		return { tone: "needs", words: "Needs you" };
	}
	if (asks !== undefined) {
		return { tone: "needs", words: asks.words };
	}
	const waited = waitedOn(data, id);
	if (waited.length > 0) {
		const whom = waited.length > 2 ? `${waited.length} agents` : waited.join(" and ");
		return { tone: "waiting", words: `Waiting on ${whom}` };
	}
	if (task !== undefined) {
		return { tone: "waiting", words: `Next: ${plainWords(task.title)}` };
	}
	if (activity === "answered") {
		return { tone: "answered", words: "New answer" };
	}
	const isMore = isPartly(data.agents.find((agent) => agent.id === id)?.plan);
	const words = isMore ? "Answered" : "Done";
	return { tone: "idle", words: answeredAt === 0 ? "Ready" : words };
}

/** What agent `agent` is, as its card says beside its name: always there, so a name is never taken for it. */
export function roleOf({ name, role, operator }: Pick<Agent, "name" | "role" | "operator">): string {
	const said = role.trim();
	if (!operator) {
		return said || "Agent";
	}
	if (OPERATOR.test(said)) {
		return said;
	}
	return said === "" || folded(said) === folded(name) ? "Operator" : `Operator · ${said}`;
}
