// How well what one drags sticks to the pointer: how far behind it is in each picture, in pixels and in pictures.
import { setTimeout as nap } from "node:timers/promises";
import { PICTURE, type Smooth, smoothOf } from "./acts.ts";
import type { Followed, Spot, Watching } from "./page.ts";

/** How often a mouse says where it is, and how fast a hand takes something across the screen. */
const TURN = 8;
const SPEED = { x: 900, y: 420 };

export interface Dragged extends Smooth {
	readonly name: string;
	/** How far behind it was: half of the pictures less, 95 of 100 less, and the furthest, in pixels. */
	readonly half: number;
	readonly behind: number;
	readonly behindMost: number;
	readonly behindFurthest: number;
	/** The same in pictures at 60 a second, 95 of 100 less. */
	readonly late: number;
	/** How many moves of the pointer the page heard of. */
	readonly moves: number;
}

/** Where the pointer was at `at`: between two places it was seen at, on the line between them. */
function between(path: readonly Spot[], at: number): Spot | undefined {
	const next = path.findIndex((spot) => spot.at >= at);
	const [after, before] = [path[next], path[next - 1]];
	if (after === undefined || before === undefined) {
		return next === -1 ? path.at(-1) : after;
	}
	const part = (at - before.at) / Math.max(1e-6, after.at - before.at);
	return { at, x: before.x + (after.x - before.x) * part, y: before.y + (after.y - before.y) * part };
}

const sortedAt = (all: readonly number[], part: number): number =>
	all.toSorted((a, b) => a - b)[Math.min(all.length - 1, Math.floor(all.length * part))] ?? Number.NaN;

/** How often the distance is taken, in milliseconds. */
const EVERY = 2;

/**
 * How far behind the pointer it was, all the while that moved, as one sees it: between two pictures it stands still and the
 * pointer goes on. `from`: where the pointer took it.
 */
function behindOf({ pointer, item }: Followed, from: Pick<Spot, "x" | "y">): readonly number[] {
	const [first, last, start] = [pointer[0], pointer.at(-1), item[0]];
	if (first === undefined || last === undefined || start === undefined) {
		return [];
	}
	// Where it is held: as far from the pointer as when both stood still.
	const held = { x: from.x - start.x, y: from.y - start.y };
	const all: number[] = [];
	for (let at = first.at + 80; at < last.at; at += EVERY) {
		const [now, shown] = [between(pointer, at), item.findLast((spot) => spot.at <= at)];
		if (now !== undefined && shown !== undefined) {
			all.push(Math.hypot(now.x - held.x - shown.x, now.y - held.y - shown.y));
		}
	}
	return all;
}

/** Takes what is at `from` to and fro for `ms`, as a hand does, and lets it go where it was; `selector` finds it. */
export async function dragged(
	watching: Watching,
	name: string,
	{
		from,
		selector,
		ms = 2400,
	}: { readonly from: { x: number; y: number }; readonly selector: string; readonly ms?: number },
): Promise<Dragged> {
	const { page } = watching;
	const { mouse } = page;
	await mouse.move(from.x, from.y);
	await nap(120);
	await mouse.down();
	await watching.start();
	await watching.follow(selector);
	const began = performance.now();
	const going: Promise<unknown>[] = [];
	const half = ms / 4;
	for (let turn = 1; performance.now() - began < ms; turn++) {
		const at = performance.now() - began;
		// There, back, there and back, at one speed: a triangle.
		const way = Math.abs(((at + half) % (2 * half)) - half);
		const [x, y] = [from.x + (way / 1000) * SPEED.x, from.y + (way / 1000) * SPEED.y];
		going.push(
			watching.hasTools
				? watching.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 })
				: mouse.move(x, y),
		);
		await nap(Math.max(0, began + turn * TURN - performance.now()));
	}
	await Promise.all(going);
	const followed = await watching.followed();
	const { pictures } = await watching.kept();
	await mouse.move(from.x, from.y);
	await nap(60);
	await mouse.up();
	const behind = behindOf(followed, from);
	const speed = Math.hypot(SPEED.x, SPEED.y);
	return {
		name,
		...smoothOf(pictures),
		behind: sortedAt(behind, 0.5),
		behindMost: sortedAt(behind, 0.95),
		behindFurthest: Math.max(...behind),
		late: ((sortedAt(behind, 0.95) / speed) * 1000) / PICTURE,
		moves: followed.pointer.length,
	};
}

/** Brings what `selector` finds to `x`, `y` on the page, by the wheel over a bare spot, as one who goes there does. */
async function bring(
	{ page }: Watching,
	selector: string,
	to: { readonly x: number; readonly y: number },
): Promise<void> {
	const at = () =>
		page.evaluate((what) => {
			const box = document.querySelector(what)?.getBoundingClientRect();
			return box === undefined ? undefined : { x: box.x, y: box.y };
		}, selector);
	for (let tries = 0; tries < 6; tries++) {
		const now = await at();
		if (now === undefined) {
			throw new Error(`${selector} isn't there`);
		}
		if (Math.hypot(now.x - to.x, now.y - to.y) < 3) {
			break;
		}
		await page.evaluate(
			([dx, dy]) => {
				const stage = document.querySelector("[data-kurowire-stage]");
				stage?.dispatchEvent(
					new WheelEvent("wheel", {
						bubbles: true,
						cancelable: true,
						deltaX: dx,
						deltaY: dy,
						clientX: 900,
						clientY: 500,
					}),
				);
			},
			[now.x - to.x, now.y - to.y] as const,
		);
		await nap(260);
	}
	// What came into view is drawn.
	await nap(1800);
}

const card = (name: string) => `[data-kurowire-name="${name}"]`;
const HEAD = "header strong";

/** What is dragged: what finds it, what of it is taken, and what is selected along with it. */
const THINGS: Readonly<
	Record<string, { readonly selector: string; readonly by: string; readonly with?: readonly string[] }>
> = {
	"an agent": { selector: card("Agent 3"), by: HEAD },
	"an operator, 9 uplinks": { selector: card("Agent 1"), by: HEAD },
	"a note": { selector: card("Note 1"), by: HEAD },
	"a cell": { selector: '[data-kurowire-cell-name="Cell 1"]', by: "header" },
	"a group": { selector: '[data-kurowire-group-name="Group 1"]', by: "header" },
	"ten at once": {
		selector: card("Agent 3"),
		by: HEAD,
		with: ["Agent 1", "Agent 2", "Agent 4", "Agent 5", "Agent 6", "Agent 7", "Agent 8", "Note 1"].map(card),
	},
};

/** Drags one of each kind over the grid. */
export async function dragsOf(watching: Watching, where: string): Promise<readonly Dragged[]> {
	const { page } = watching;
	const all: Dragged[] = [];
	for (const [name, { selector, by, with: others = [] }] of Object.entries(THINGS)) {
		await bring(watching, selector, { x: 560, y: 240 });
		if (others.length > 0) {
			// By the keys' way: each pressed with Shift, wherever it is.
			await page.locator(`${selector} ${by}`).first().click();
			for (const other of others) {
				await page.locator(`${other} ${by}`).first().dispatchEvent("pointerdown", {
					bubbles: true,
					button: 0,
					shiftKey: true,
					pointerId: 1,
					isPrimary: true,
				});
			}
			await nap(300);
		}
		const box = await page.locator(`${selector} ${by}`).first().boundingBox();
		if (box === null) {
			throw new Error(`${name} can't be taken`);
		}
		const from = { x: box.x + Math.min(24, box.width / 2), y: box.y + box.height / 2 };
		all.push(await dragged(watching, `${name}, ${where}`, { from, selector }));
		await nap(500);
	}
	return all;
}

export const draggedRows = (all: readonly Dragged[]) =>
	all.map(({ name, behind, behindMost, behindFurthest, late, half, most, longest, perSecond, moves, pictures }) => ({
		what: name,
		"px behind, half": Math.round(behind * 10) / 10,
		"95 of 100": Math.round(behindMost * 10) / 10,
		furthest: Math.round(behindFurthest),
		"pictures late": Math.round(late * 10) / 10,
		"ms, half": Math.round(half * 10) / 10,
		"ms, 95": Math.round(most * 10) / 10,
		"ms, longest": Math.round(longest),
		"pictures a second": Math.round(perSecond),
		"moves heard": moves,
		pictures,
	}));
