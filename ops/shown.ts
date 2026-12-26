// Notes as an operator works with them: one the project has already is shown, and one is given another name. An operator
// acts for a person, so it does neither to what that person couldn't.

import {
	callerKeyOf,
	forbidden,
	invalid,
	type ThingId,
	ThingPlace,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { type Place, spotAt } from "../board/arranging.ts";
import { withLink } from "../board/changes.ts";
import { folded } from "../board/names.ts";
import { freeSpot } from "../board/spots.ts";
import { agentOf, type Board } from "../board.ts";
import { newId } from "../deliver.ts";
import { type NoteScope, type Pin, SHOWN_KINDS } from "../shapes.ts";
import { boardOf, edit, KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { setScope, whyLocked } from "./notes.ts";
import { type Actor, readySector, type Site } from "./site.ts";

/** How large it is there where nobody says, as one a person adds from the project. */
const SIZE = { w: 420, h: 360 };

interface Wanted {
	readonly thing: ThingId;
	readonly sector: string;
	readonly scope: Exclude<NoteScope, "global">;
	readonly at: Place | undefined;
	readonly w?: number | undefined;
	readonly h?: number | undefined;
}

/** Shows `thing`, which is in the project already; the note that shows it in that sector, if one does. */
export async function showThing(
	{ grid, place, root }: Site,
	actor: Actor,
	{ thing, sector, scope, at, w = SIZE.w, h = SIZE.h }: Wanted,
): Promise<Pin> {
	const things = await root.get(Things, {});
	const { board } = await boardOf(grid, root);
	readySector(board, sector);
	// What it is and what it is called Pi says, not who asks. Both have to see it: the operator, and whom it acts for.
	const [theirs, own] = await Promise.all([
		things.answerOf({ workspace: place, thing, callerKey: callerKeyOf(actor.sponsor) }, root),
		things.answerOf({ workspace: actor.from, thing, callerKey: callerKeyOf(actor.caller) }, root),
	]);
	const isGlobal = await (await root.get(KurowireStore, {})).isGlobal({ thing }, root);
	const isHere = theirs?.depth === 0 || isGlobal;
	if (theirs === null || own === null || !isHere) {
		throw invalid(
			"args",
			"kurowire: this project has nothing by that id that you and the person you work for can open. What is in a session has to be moved to the project first",
		);
	}
	const { kind, name } = theirs;
	if (!Object.hasOwn(SHOWN_KINDS, kind)) {
		throw invalid("args", `kurowire: ${name} can't be shown on a grid: only documents, boards and widgets can`);
	}
	const isIt = (pin: Pin) => pin.thing === thing && pin.sector === sector;
	const after = await edit(
		grid,
		(now) => {
			if (now.pins.some(isIt)) {
				return now;
			}
			const near = agentOf(now, actor.operator?.id ?? "");
			const spot =
				at === undefined
					? freeSpot(now, sector, { w, h }, near?.sector === sector ? near : undefined)
					: spotAt(now, sector, { w, h }, at);
			const id = `pin-${newId()}`;
			const pin: Pin = { id, thing, kind, name, sector, scope, grows: false, ...spot, w, h };
			const added = { ...now, pins: [...now.pins, pin] };
			return near === undefined ? added : withLink(added, id, near.id, "operator");
		},
		root,
	);
	return sure(after.pins.find(isIt));
}

/** What is changed of a note: what is given. */
interface NoteChange {
	readonly name?: string;
	readonly scope?: Exclude<NoteScope, "global">;
}

/** Changes note `id`. All that may refuse it comes first: it is changed as asked, or not at all. */
export async function changeNote(site: Site, actor: Actor, id: string, { name, scope }: NoteChange): Promise<void> {
	const { grid, root } = site;
	const { board } = await boardOf(grid, root);
	const things = await root.get(Things, {});
	const thing = board.pins.find((pin) => pin.id === id)?.thing;
	const own =
		thing === undefined
			? null
			: await things.answerOf({ workspace: actor.from, thing, callerKey: callerKeyOf(actor.caller) }, root);
	// One that is hidden from the operator is told apart from none by nobody.
	if (thing === undefined || own === null) {
		throw invalid("args", "kurowire: that note is not on the grid any more");
	}
	const rename = name === undefined ? undefined : await renaming(site, actor, { board, thing, name });
	if (scope !== undefined) {
		await setScope(site, actor, { id, scope, leave: false }, root);
	}
	await rename?.();
}

/** What gives `thing`, shown on `board`, the name `name`: its document has it then, wherever it is. Refused as it is asked. */
async function renaming(
	{ grid, root }: Site,
	actor: Actor,
	{ board, thing, name }: { readonly board: Board; readonly thing: ThingId; readonly name: string },
) {
	const things = await root.get(Things, {});
	const locked = actor.operator === null ? "" : await whyLocked(thing, actor.operator.id, root);
	if (locked !== "") {
		throw forbidden(locked);
	}
	const home = sure(await until((await root.get(ThingPlace, { thing })).workspace, () => true, root));
	const there = await things.answerOf({ workspace: home, thing: home, callerKey: callerKeyOf(actor.sponsor) }, root);
	if (there?.ticks.includes("rename") !== true) {
		throw forbidden("kurowire: the person you work for may not rename that note");
	}
	// Agents find a note by its name.
	const others = board.pins.filter((pin) => pin.thing !== thing);
	const names = await Promise.all(others.map((pin) => things.nameOf({ thing: pin.thing }, root)));
	if (names.some((each) => folded(each ?? "") === folded(name))) {
		throw invalid("args", `kurowire: there is a note named ${name} on this grid already; pick another name`);
	}
	const { renameThing } = sure(withTicks(await root.get(Workspace, { workspace: home }), "rename"));
	return async () => {
		await renameThing({ thing, name }, root);
		await edit(
			grid,
			(now) => ({ ...now, pins: now.pins.map((pin) => (pin.thing === thing ? { ...pin, name } : pin)) }),
			root,
		);
	};
}
