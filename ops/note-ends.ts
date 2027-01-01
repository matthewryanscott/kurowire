// A note deleted, with the document, board or widget it shows: for everyone, on every grid. Pi has no way back from that,
// so it is first said what goes with it (`endsOf`). Who may do it is Pi's to say: whoever may delete where it lives.

import {
	callerKeyOf,
	epochNow,
	forbidden,
	invalid,
	type ThingId,
	ThingPlace,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import type { Board } from "../board.ts";
import { DeletedNotes } from "../deleted-notes.ts";
import { newId } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import type { NoteEnd } from "../seen.ts";
import type { Pin } from "../shapes.ts";
import { boardOf, everyBoard, KurowireStore } from "../store.ts";
import { VIEW_KIND } from "../view-card.ts";
import { takeOff } from "./notes.ts";
import { handOf } from "./roles.ts";
import type { Actor, Site } from "./site.ts";

/** What there is of notes `ids` to delete, each thing once, and what goes with each. */
export async function endsOf(site: Site, actor: Actor, ids: readonly string[]): Promise<NoteEnd[]> {
	const { grid, root } = site;
	const { board } = await boardOf(grid, root);
	const store = await root.get(KurowireStore, {});
	const boards = await everyBoard(root);
	const pins = new Map(board.pins.filter(({ id }) => ids.includes(id)).map((pin) => [pin.thing as string, pin]));
	const ends: NoteEnd[] = [];
	await inTurn([...pins.values()], async (pin) => {
		const isGlobal = await store.isGlobal({ thing: pin.thing }, root);
		const others = boards.filter(
			(row) => row.grid !== grid && row.board.pins.some(({ thing }) => thing === pin.thing),
		);
		const named = await Promise.all(others.map((other) => nameFor(actor, other, root)));
		const alsoOn = named.filter((name) => name !== undefined);
		ends.push({
			...{ id: pin.id, isGlobal, alsoOn },
			others: named.length - alsoOn.length,
			why: await whyNot(actor, board, { pin, isGlobal }, root),
		});
	});
	return ends;
}

/** What Pi says of `thing` in `workspace` to whom `actor` works for; `null`: it isn't for them. */
async function answerFor({ sponsor }: Actor, workspace: WorkspaceId, thing: WorkspaceId | ThingId, root: Root) {
	return (await root.get(Things, {})).answerOf({ workspace, thing, callerKey: callerKeyOf(sponsor) }, root);
}

/** What another grid is called for whoever may see it. */
async function nameFor(
	actor: Actor,
	{ grid, place }: { readonly grid: ThingId; readonly place: WorkspaceId },
	root: Root,
): Promise<string | undefined> {
	const there = await answerFor(actor, place, grid, root);
	const project = await answerFor(actor, place, place, root);
	return there === null || project === null ? undefined : `${there.name} in ${project.name}`;
}

/** Why `actor` may not delete what `pin` shows; `""`: they may. */
async function whyNot(
	actor: Actor,
	board: Board,
	{ pin, isGlobal }: { readonly pin: Pin; readonly isGlobal: boolean },
	root: Root,
): Promise<string> {
	if (pin.kind === VIEW_KIND) {
		return "Take the View off the grid instead. To delete the View itself, open it in Pi";
	}
	if (actor.operator !== null && isGlobal && !board.settings.agentsEditGlobals) {
		return "It is global, so agents in every project read it. Deleting it is the person's, or they let you, in the settings under Guardrails";
	}
	const home = await until((await root.get(ThingPlace, { thing: pin.thing })).workspace, () => true, root);
	const answer = home === null ? null : await answerFor(actor, home, home, root);
	if (home === null || answer?.ticks.includes("move") === true) {
		return "";
	}
	const who = actor.operator === null ? "You may" : "The person you work for may";
	return `${who} not delete anything in ${answer?.name ?? "the place where it lives"}. Somebody who may change what is there can`;
}

/**
 * Deletes what notes `ids` show and takes it off every grid. Where that is more than this grid's, and nobody said
 * `everywhere`, it does nothing but answer what would go.
 */
export async function deleteNotes(
	site: Site,
	actor: Actor,
	{ ids, everywhere }: { readonly ids: readonly string[]; readonly everywhere: boolean },
): Promise<{ readonly deleted: boolean; readonly ends: NoteEnd[] }> {
	const { grid, root } = site;
	const { board } = await boardOf(grid, root);
	const ends = await endsOf(site, actor, ids);
	if (ends.length === 0) {
		throw invalid("args", "kurowire: that note is not on this grid");
	}
	const no = ends.find(({ why }) => why !== "");
	if (no !== undefined) {
		throw forbidden(`kurowire: ${no.why}`);
	}
	if (!everywhere && ends.some(({ alsoOn, others, isGlobal }) => isGlobal || alsoOn.length + others > 0)) {
		return { deleted: false, ends };
	}
	const { by } = await handOf(actor, root);
	const things = await root.get(Things, {});
	const store = await root.get(KurowireStore, {});
	const log = await root.get(DeletedNotes, {});
	await inTurn(
		board.pins.filter(({ id }) => ends.some((end) => end.id === id)),
		async ({ thing, name, kind }) => {
			const showing = (await everyBoard(root)).filter((row) => row.board.pins.some((pin) => pin.thing === thing));
			await things.remove({ thing }, root);
			await store.setGlobal({ thing, global: false, at: epochNow() }, root);
			await inTurn(showing, async (row) => {
				await takeOff(row.grid, thing, root);
				await log.add({ grid: row.grid, note: { id: newId(), at: epochNow(), name, kind, by } }, root);
			});
		},
	);
	return { deleted: true, ends };
}

/** Which of `pins` show something that was deleted. */
export async function goneOf(pins: readonly Pin[], root: Root): Promise<readonly Pin[]> {
	const things = await root.get(Things, {});
	const kinds = await Promise.all(pins.map(({ thing }) => things.kindOf({ thing }, root)));
	return pins.filter((pin, at) => kinds[at] !== pin.kind);
}
