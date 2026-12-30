// The order in which one goes from card to card on a phone: the grid's own, by rows, each from the left. First who works, a
// cell and then who is in it; then the notes and their groups. Pure.

import { cellBox } from "../board/spots.ts";
import type { CellView } from "../cells/cell-card.tsx";
import type { Point } from "../geometry.ts";
import type { Card } from "../grid/shown.ts";
import type { GroupView } from "../groups/group-card.tsx";
import type { Agent, Pin } from "../shapes.ts";

/** What one can be inside of. */
export type Page =
	| { readonly kind: "agent"; readonly id: string; readonly agent: Agent }
	| { readonly kind: "cell"; readonly id: string; readonly view: CellView }
	| { readonly kind: "note"; readonly id: string; readonly pin: Pin }
	| { readonly kind: "group"; readonly id: string; readonly view: GroupView };

export function nameOf(page: Page): string {
	switch (page.kind) {
		case "agent":
			return page.agent.name;
		case "cell":
			return page.view.cell.name;
		case "note":
			return page.pin.name;
		case "group":
			return page.view.group.name;
	}
}

/** So high is a row, in the grid's units: what begins within one stands beside each other. */
const ROW = 200;
interface Standing extends Point {
	readonly page: Page;
}
const byPlace = (one: Point, other: Point): number =>
	Math.floor(one.y / ROW) - Math.floor(other.y / ROW) || one.x - other.x;

const agentPage = (agent: Agent): Page => ({ kind: "agent", id: agent.id, agent });

export function orderOf(
	cards: readonly Card[],
	cells: readonly CellView[],
	groups: readonly GroupView[],
): readonly Page[] {
	const working: readonly Standing[] = [
		...cards.flatMap((card) => ("thing" in card ? [] : { x: card.x, y: card.y, page: agentPage(card) })),
		...cells.map((view) => ({
			...cellBox({ agents: view.members }, view.cell),
			page: { kind: "cell", id: view.cell.id, view } as const,
		})),
	];
	const notes: readonly Standing[] = [
		...cards.flatMap((card) =>
			"thing" in card ? { x: card.x, y: card.y, page: { kind: "note", id: card.id, pin: card } as const } : [],
		),
		...groups.map((view) => ({
			x: view.group.x,
			y: view.group.y,
			page: { kind: "group", id: view.group.id, view } as const,
		})),
	];
	return [...working.toSorted(byPlace), ...notes.toSorted(byPlace)].flatMap(({ page }) =>
		page.kind === "cell" ? [page, ...page.view.members.map(agentPage)] : [page],
	);
}

/** Where in `order` card `id` is found: a note in a group with that. */
export const placeIn = (order: readonly Page[], id: string | undefined): number =>
	order.findIndex(
		(page) => page.id === id || (page.kind === "group" && page.view.notes.some((note) => note.id === id)),
	);

/** What card `id` is called; `undefined`: it isn't there. */
export function nameIn(order: readonly Page[], id: string | undefined): string | undefined {
	const page = order[placeIn(order, id)];
	if (page?.kind === "group" && page.id !== id) {
		return page.view.notes.find((note) => note.id === id)?.name;
	}
	return page && nameOf(page);
}

/** The card on the map that `id` is seen as: one in a cell or a group is that. */
export function cardOf(order: readonly Page[], id: string): string {
	const page = order.find((each) => each.id === id);
	if (page?.kind === "agent" && page.agent.cell !== null) {
		return page.agent.cell;
	}
	return order[placeIn(order, id)]?.id ?? id;
}
