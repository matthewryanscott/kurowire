// What moves the view: a card shown wherever it is, a conversation opened in its cell, all of a sector fitted.

import { CARD } from "../board/spots.ts";
import { groupWith, membersOf } from "../board.ts";
import { foldCrews, foldedCrews, isCollapsed, readCell, readIn } from "../collapsed.ts";
import { type Placed, toShow } from "../geometry.ts";
import type { Data } from "../kurowire.ts";
import { beginOn, showAllOn, showOn } from "../phone/looks.ts";
import { framed, framedOne, INSETS, isClear, NEAR } from "../stores/framing.ts";
import { HALF } from "../stores/levels.ts";
import { putCaret } from "./caret.ts";
import { NO_INTENT } from "./focus.ts";
import type { Scene } from "./scene.ts";

/** For how many frames a card asked for is waited for: its grid may only be opening. */
export const PATIENCE = 300;

export type View = ReturnType<typeof viewOf>;

/** Shows all of the sector, or the cards `ids`. */
function fitAll(scene: Scene, ids?: readonly string[], glides = true): void {
	const { boxes, camera, now } = scene;
	if (now().isPhone) {
		showAllOn(scene, ids, glides);
		return;
	}
	const all = boxes.all().filter((box) => ids === undefined || ids.includes(box.id));
	if (all.length === 0) {
		return;
	}
	const to = framed(all, camera.size);
	if (glides) {
		camera.glide(to);
	} else {
		camera.jump(to);
	}
}

/** Shows a sector one has never seen, or that is another one by now: with all of its cards. */
function begin(scene: Scene): void {
	const { boxes, camera, now } = scene;
	if (now().isPhone) {
		beginOn(scene);
		return;
	}
	if (boxes.all().length === 0) {
		// The first card goes to the grid's origin: in the middle of the view.
		camera.jump({ x: (CARD.w - camera.size.width) / 2, y: (CARD.h - camera.size.height) / 2, zoom: 1 });
	}
	fitAll(scene, undefined, false);
}

/** Has `box` be in sight, near enough: the view stays where it is as long as that will do, and as near as it is from `least` on. */
function bringBox(scene: Scene, box: Placed, least: number): void {
	const { camera, now } = scene;
	if (now().isPhone) {
		showOn(scene, box.id);
	} else if (camera.value.zoom < least || !isClear(box, camera.value, camera.size)) {
		const { zoom } = camera.value;
		camera.glide(framedOne(box, camera.size, zoom, zoom < least ? NEAR : least));
	}
}

export function viewOf(scene: Scene) {
	const { boxes, camera, intent, now, setDialog, setFocused, setSector, setSelected, sight } = scene;
	const agentAt = (id: string) => now().data.agents.find((agent) => agent.id === id);

	/** The cell or the group that `id` is a row of. */
	const holderOf = (id: string): string | undefined => agentAt(id)?.cell ?? groupWith(now().data, id)?.id;

	const showAll = (ids?: readonly string[]): void => fitAll(scene, ids);

	/** Opens the sector whose view is kept as `key`: as it was left while that shows its cards. */
	const open = (key: string): void => {
		if (!camera.open(key)) {
			begin(scene);
		}
	};

	/** Where `at` is on sector `sector`, in its cell or its group if it is in one; `undefined`: not there yet. */
	const boxIn = (sector: string, at: string): Placed | undefined => {
		const cell = holderOf(at);
		if (cell !== undefined && readIn(cell) !== at) {
			readCell(cell, at);
		}
		// No size yet: the grid itself is only being opened.
		return now().sector === sector && camera.size.width > 0 ? boxes.of(cell ?? at) : undefined;
	};

	/** Brings the card of `at` into view as soon as it is there: for so many frames it is waited for. */
	const bringIntoView = (sector: string, at: string, least: number, frames = PATIENCE): void => {
		const box = boxIn(sector, at);
		if (box === undefined) {
			if (frames > 0) {
				requestAnimationFrame(() => bringIntoView(sector, at, least, frames - 1));
			}
			return;
		}
		bringBox(scene, box, least);
	};

	/** Unfolds the crews that any of `ids` went out of sight with, and answers whose they are. */
	const unfold = (ids: readonly string[]): readonly string[] => {
		const over = foldedCrews().filter((operator) =>
			now()
				.crews.get(operator)
				?.some((each) => ids.includes(each)),
		);
		if (over.length > 0) {
			foldCrews(over, false);
		}
		return over;
	};

	/** Shows sector `to`, and `at` on it when given, at least so near. */
	const show = (to: string, at?: string, least = NEAR): void => {
		setFocused(undefined);
		if (to !== now().sector) {
			setSector(to);
		} else if (at === undefined && !camera.open()) {
			// There already, and lost: back to its cards.
			showAll();
		}
		if (at === undefined) {
			return;
		}
		// Folded away, it comes back with those it is folded with.
		unfold([at]);
		// One in a cell or a group is read there.
		const cell = holderOf(at);
		if (cell !== undefined) {
			readCell(cell, at);
		}
		setSelected(new Set([at]));
		sight.choose(at);
		// Once its card is there: a new one arrives with the grid's next state.
		requestAnimationFrame(() => bringIntoView(to, at, least));
	};

	/** Shows cards `ids` of sector `to`, all in one view, once they are there. */
	const showThese = (to: string, ids: readonly string[]): void => {
		setFocused(undefined);
		setSector(to);
		setSelected(new Set(ids));
		const look = (frames: number): void => {
			const isThere = now().sector === to && camera.size.width > 0 && ids.every((id) => boxes.of(id) !== undefined);
			if (isThere) {
				showAll(ids);
			} else if (frames > 0) {
				requestAnimationFrame(() => look(frames - 1));
			}
		};
		requestAnimationFrame(() => look(PATIENCE));
	};

	/** Shows a cell, with the crews unfolded that its agents went out of sight with. */
	const showCell = ({ id, sector }: Data["cells"][number]): void => {
		unfold(membersOf(now().data, id).map((agent) => agent.id));
		show(sector, id);
	};

	/** Moves the view as far as it must to have card `id` whole in it, and no nearer. */
	const goAlong = (id: string): void => {
		const box = boxes.of(id);
		if (box === undefined) {
			return;
		}
		const { x, y, zoom } = camera.value;
		const by = toShow(box, camera.view(), zoom, INSETS);
		if (by.x !== 0 || by.y !== 0) {
			camera.glide({ x: x + by.x, y: y + by.y, zoom });
		}
	};

	/** The keys came to card `id`, by Tab: it is the one selected, and the view goes along. What it holds comes with Enter. */
	const reach = (id: string): void => {
		sight.choose(undefined);
		setSelected(new Set([id]));
		goAlong(id);
	};

	/** Shows an agent's conversation in its cell, or none there. */
	const read = (cell: string, agent: string | undefined): void => {
		readCell(cell, agent);
		// Opened to be read: it doesn't take the caret as it comes.
		intent.current = NO_INTENT;
		if (agent === undefined) {
			return;
		}
		// The conversation opens beside the rows: at the edge of the window the view goes along, as far as it must.
		requestAnimationFrame(() => goAlong(cell));
	};

	/** Has the person write to agent or cell `id`. */
	const write = (id: string): void => {
		const { data, sector } = now();
		if (data.cells.some((cell) => cell.id === id)) {
			const ids = membersOf(data, id).map((agent) => agent.id);
			if (ids.length > 0) {
				setDialog({ kind: "write", ids, cell: id });
			}
			return;
		}
		if (now().isPhone) {
			setFocused(id);
			putCaret(scene, id);
			return;
		}
		const inCell = (agentAt(id)?.cell ?? null) !== null;
		// A collapsed card has nothing to write in: its session opens large.
		if (!inCell && isCollapsed({ id, kind: "agent" })) {
			setFocused(id);
			return;
		}
		// Chosen, it has the field one writes in from there on.
		show(sector, id, HALF);
		putCaret(scene, id);
	};

	return { showAll, showThese, open, unfold, show, showCell, reach, read, write };
}
