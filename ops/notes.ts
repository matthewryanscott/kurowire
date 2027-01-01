// Notes: made, shown, and who sees them. A global one lives in Pi's own Global place, not in the grid's project.

import {
	callerKeyOf,
	epochNow,
	forbidden,
	invalid,
	type SessionId,
	type ThingId,
	ThingPlace,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { type Place, spotAt } from "../board/arranging.ts";
import { withLink, without } from "../board/changes.ts";
import { grouped, groupThere } from "../board/groups.ts";
import { noteSize } from "../board/note-size.ts";
import { freeSpot, roomToGrow, type Size } from "../board/spots.ts";
import { agentOf, groupWith } from "../board.ts";
import { newId } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import type { NoteScope, Pin, Tint } from "../shapes.ts";
import { boardOf, edit, everyBoard, GLOBALS_MAX, KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { VIEW_KIND } from "../view-card.ts";
import { type Actor, actorKind, placeOfPi, type Site } from "./site.ts";

interface NewNote {
	readonly name: string;
	readonly text: string;
	readonly sector: string;
	readonly scope: NoteScope;
	readonly at: Place | undefined;
	readonly size: Size;
	/** Whether it gets larger as agents write more in it. */
	readonly grows: boolean;
	readonly tint?: Tint | undefined;
	/** The group it comes into, whatever its place would be. */
	readonly group?: string | undefined;
}

/** Makes a note, a document of the project or a global one, and shows it. */
export async function addNote(site: Site, actor: Actor, wanted: NewNote): Promise<Pin> {
	const { place, root } = site;
	const things = await root.get(Things, {});
	const global = wanted.scope === "global";
	const pi = await things.pi({}, root);
	if (global) {
		checkGlobal(actor);
		await checkMoreGlobals(root);
		const there = await things.answerOf({ workspace: pi, thing: pi, callerKey: callerKeyOf(actor.caller) }, root);
		if (there?.ticks.includes("make") !== true) {
			throw notYours();
		}
	}
	const { thing } = await makeThing(
		things,
		DocumentKind,
		{
			workspace: global ? pi : place,
			name: wanted.name,
			input: { markdown: wanted.text },
			by: actor.sponsor,
		},
		root,
	);
	if (global) {
		await (await root.get(KurowireStore, {})).setGlobal({ thing, global, at: epochNow() }, root);
	}
	return showNote(site, actor, thing, wanted);
}

/** Shows document `thing` as a note; the one that shows it there already, if one does. */
export async function showNote(
	{ grid, root }: Site,
	actor: Actor,
	thing: ThingId,
	{ name, sector, scope, at, size, grows, tint, group }: Omit<NewNote, "text">,
): Promise<Pin> {
	const id = `pin-${newId()}`;
	const isIt = (pin: Pin) => pin.thing === thing && pin.sector === sector;
	const board = await edit(
		grid,
		(now) => {
			if (now.pins.some(isIt)) {
				return now;
			}
			const near = actor.operator === null ? undefined : agentOf(now, actor.operator.id);
			const spot =
				at === undefined
					? freeSpot(now, sector, size, near?.sector === sector ? near : undefined)
					: spotAt(now, sector, size, at);
			const pin: Pin = {
				...{ id, thing, kind: DocumentKind.name, name, sector, scope, grows },
				...(tint === undefined ? {} : { tint }),
				...spot,
				...size,
			};
			const added = { ...now, pins: [...now.pins, pin] };
			if (group !== undefined) {
				return grouped(added, { id: "", notes: [id], into: groupThere(added, group).id }, actorKind(actor));
			}
			return actor.operator === null ? added : withLink(added, id, actor.operator.id, "operator");
		},
		root,
	);
	return sure(board.pins.find(isIt));
}

/**
 * Says who sees note `id`. A global one lives in Pi's own Global place, which every project's agents reach: its
 * document moves there, and back, as the person who asks, in their own call `ctx`. Back in this project it can't be
 * opened in others: their grids lose it, once `leave` says so. Answers how many such grids there are while it doesn't.
 */
export async function setScope(
	site: Site,
	actor: Actor,
	{ id, scope, leave }: { readonly id: string; readonly scope: NoteScope; readonly leave: boolean },
	ctx: Root,
): Promise<number> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	if (board.groups.some((group) => group.id === id)) {
		await setGroupScope(site, id, scope);
		return 0;
	}
	const shown = board.pins.find((pin) => pin.id === id);
	if (scope === "global" && shown?.kind === VIEW_KIND) {
		throw invalid("args", "kurowire: keep the View in its project");
	}
	const thing = shown?.thing;
	if (thing === undefined) {
		throw invalid("args", "kurowire: that note is not on the grid any more");
	}
	const store = await root.get(KurowireStore, {});
	const global = scope === "global";
	if ((await store.isGlobal({ thing }, root)) !== global) {
		checkGlobal(actor);
		if (global) {
			await checkMoreGlobals(root);
		}
		const others = global ? [] : await elsewhere(thing, place, root);
		if (others.length > 0 && !leave) {
			return others.length;
		}
		await moveAs(thing, global ? await placeOfPi(root) : place, ctx);
		await store.setGlobal({ thing, global, at: epochNow() }, root);
		await inTurn(others, (other) => takeOff(other, thing, root));
	}
	if (!global) {
		await edit(
			grid,
			(now) => ({ ...now, pins: now.pins.map((pin) => (pin.thing === thing ? { ...pin, scope } : pin)) }),
			root,
		);
	}
	return 0;
}

/** Says who sees all of group `id`. None is global: each global note in one is that by itself. */
async function setGroupScope({ grid, root }: Site, id: string, scope: NoteScope): Promise<void> {
	if (scope === "global") {
		throw invalid("args", "kurowire: a group can't be global; a note in it can");
	}
	await edit(
		grid,
		(now) => ({ ...now, groups: now.groups.map((group) => (group.id === id ? { ...group, scope } : group)) }),
		root,
	);
}

/**
 * Why the agents of session `session` may not change `thing`; `""`: they may. What stands in a global note holds in every
 * project, so none of them changes one by itself, on a grid or not, until a person lets those of its grid do that.
 */
export async function whyLocked(thing: ThingId, session: SessionId, root: Root): Promise<string> {
	const store = await root.get(KurowireStore, {});
	if (!(await store.isGlobal({ thing }, root))) {
		return "";
	}
	const on = (await everyBoard(root)).filter(({ board }) => agentOf(board, session) !== undefined);
	if (on.some(({ board }) => board.settings.agentsEditGlobals)) {
		return "";
	}
	const how = on.length === 0 ? "" : ", or that they can let you, in the grid's settings under Guardrails";
	return `kurowire: this is a global note, which agents in every project read, so changing it is the person's. You can tell them what should change${how}`;
}

/** What document `thing` says now, as it is read in `place`. */
export async function textOf(thing: ThingId, place: WorkspaceId, root: Root): Promise<string> {
	const document = await root.get(DocumentKind.contract, { workspace: place, thing: thing as never });
	return (await withTicks(document, "read")?.readText({}, root))?.markdown ?? "";
}

/** On how many grids one document grows. */
const GROWN_MAX = 100;

/**
 * Has the notes that show document `thing`, on any grid, grow with what an agent wrote in it, as far as there is room. One
 * somebody has sized stays as it is, and none gets smaller by itself.
 */
export async function growNotes(thing: ThingId, root: Root): Promise<void> {
	const { growing } = await root.get(KurowireStore, {});
	const { items } = await growing.of.page({ thing }, GROWN_MAX, root);
	await inTurn(items, async ({ grid }) => {
		const { place } = await boardOf(grid, root);
		const text = await textOf(thing, place, root);
		await edit(
			grid,
			(now) => {
				const pins = now.pins.map((pin) =>
					// In a group it has no card to grow.
					pin.thing === thing && pin.grows && groupWith(now, pin.id) === undefined
						? { ...pin, ...roomToGrow(now, pin, (w) => noteSize(text, w)) }
						: pin,
				);
				return pins.some((pin, at) => pin.w !== now.pins[at]?.w || pin.h !== now.pins[at]?.h)
					? { ...now, pins }
					: now;
			},
			root,
		);
	});
}

/** Refuses an operator what changes what the agents of every project are told. */
function checkGlobal(actor: Actor): void {
	if (actor.operator !== null) {
		throw forbidden(
			"kurowire: a global note is visible to every agent in every project, so what is global is the person's to say: they choose it on the note's card. Yours to choose are linked and grid",
		);
	}
}

/** Refuses one more global note than every agent can be told of. */
async function checkMoreGlobals(root: Root): Promise<void> {
	const { items } = await (await root.get(KurowireStore, {})).globals.all.page({}, GLOBALS_MAX, root);
	if (items.length >= GLOBALS_MAX) {
		throw invalid(
			"args",
			`kurowire: there are ${GLOBALS_MAX} global notes already, and every agent is told of each; make one of them visible to one grid first`,
		);
	}
}

const notYours = () =>
	forbidden(
		"kurowire: a global note lives in Pi's Global place, and you may not put one there. An owner of this Pi may",
	);

/** Moves document `thing` to place `to`, as who made the call `ctx`. */
async function moveAs(thing: ThingId, to: WorkspaceId, ctx: Root): Promise<void> {
	const from = await until((await ctx.get(ThingPlace, { thing })).workspace, () => true, ctx);
	if (from === to) {
		return;
	}
	const there = await ctx.get(Workspace, { workspace: to }).catch(() => undefined);
	const move = there === undefined ? undefined : withTicks(there, "move");
	if (move === undefined) {
		throw notYours();
	}
	await move.moveThing({ thing, from }, ctx);
}

/** The grids of other projects than `place` that show document `thing`. */
async function elsewhere(thing: ThingId, place: WorkspaceId, root: Root): Promise<ThingId[]> {
	return (await everyBoard(root)).flatMap((row) =>
		row.place !== place && row.board.pins.some((pin) => pin.thing === thing) ? [row.grid] : [],
	);
}

/** Takes note `thing` off grid `grid`, where it can't be opened any more. */
export const takeOff = (grid: ThingId, thing: ThingId, root: Root) =>
	edit(
		grid,
		(now) =>
			without(
				now,
				now.pins.filter((pin) => pin.thing === thing).map((pin) => pin.id),
			),
		root,
	);
