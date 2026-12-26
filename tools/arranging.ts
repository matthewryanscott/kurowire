// What an operator does with the grid as a surface, which it can't see: it is told where everything stands, says where
// things go by their names, and shows the person something.

import { arr, bool, described, invalid, num, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { overlapsOf } from "../board/arranging.ts";
import { boundsOf, isLookedAt } from "../geometry.ts";
import { Coordinate, type Desk, Extent, Name, type Standing } from "../shapes.ts";
import { EndName, endNamed, SectorName, sectorNamed } from "./names.ts";
import { gridTool, type Held, scripted } from "./on-grid.ts";

/** Where something goes, as an agent says it. */
export const Spot = obj({
	x: opt(Coordinate),
	y: opt(Coordinate),
	beside: opt(described(Name, "Next to this agent, cell or note, where there is room; instead of x and y.")),
	side: opt(described(oneOf("right", "left", "below", "above"), "On which side of it; left out: right.")),
	gap: opt(described(num({ min: 0, max: 5000 }), "How far off; left out: enough for uplinks between them.")),
});
type Spot = Static<typeof Spot>;

/** The same as an option of a tool that adds something. */
export const At = opt(described(Spot, "Where it stands, x and y or beside something; left out: a free spot near you."));

/** `at` as the grid takes it. */
export function placeOf(desk: Desk, at: Spot | undefined) {
	const { x, y, beside, side = "right", gap } = at ?? {};
	if (beside !== undefined) {
		return { beside: { id: endNamed(desk, beside), side, ...(gap === undefined ? {} : { gap }) } };
	}
	if ((x === undefined) !== (y === undefined)) {
		throw invalid("args", "kurowire: a spot is both x and y");
	}
	return { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) };
}

export const sizeOf = ({
	width,
	height,
}: {
	readonly width?: number | undefined;
	readonly height?: number | undefined;
}) => ({
	...(width === undefined ? {} : { w: width }),
	...(height === undefined ? {} : { h: height }),
});

const Item = obj({
	name: str(),
	kind: oneOf("agent", "note", "cell"),
	x: num(),
	y: num(),
	width: num(),
	height: num(),
	/** Who is in a cell. */
	agents: arr(str()),
});
const Overlaps = arr(arr(str()));

/** What each thing is called: a note by its document, as the agent is told it. */
function namesOn(desk: Desk): (one: Pick<Standing, "id" | "name">) => string {
	const names = new Map<string, string>(
		[desk.me, ...desk.peers, ...desk.cells, ...desk.notes].map(({ id, name }) => [id, name]),
	);
	return ({ id, name }) => names.get(id) ?? name;
}

/** `all` that stands in a sector as an agent reads it, or of it only what `ids` name; and what lies over that. */
function told(desk: Desk, all: readonly Standing[], ids = all.map(({ id }) => id)) {
	const nameOf = namesOn(desk);
	const called = (id: string) => nameOf(all.find((each) => each.id === id) ?? { id, name: "?" });
	const agents = new Map<string, string>([desk.me, ...desk.peers].map(({ id, name }) => [id, name]));
	return {
		items: all
			.filter(({ id }) => ids.includes(id))
			.map((each) => ({
				name: nameOf(each),
				kind: each.kind,
				x: each.x,
				y: each.y,
				width: each.w,
				height: each.h,
				agents: each.holds.flatMap((id) => agents.get(id) ?? []),
			})),
		overlaps: overlapsOf(all)
			.filter((pair) => pair.some((id) => ids.includes(id)))
			.map((pair) => pair.map(called)),
	};
}

const UNITS =
	"x grows to the right and y down, from any origin; x and y are a thing's upper left corner. One unit is a pixel on the person's screen at zoom 1. " +
	"An agent's card is usually 420 by 520, or 420 by 340 for one you spawned.";

export const arrangingTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("layout"),
		description:
			`Where everything in a sector stands (yours when left out): each agent, note and cell with its place and size, what lies over what, and what all of it takes. ${UNITS} ` +
			"An agent in a cell is a row of it: the cell has the place, and is as large as what is in it.",
		parameters: obj({ sector: opt(SectorName) }),
		answers: obj({
			sector: str(),
			items: arr(Item),
			overlaps: Overlaps,
			bounds: obj({ x: num(), y: num(), width: num(), height: num() }),
		}),
		replay: "safe",
		run: async ({ sector }, { use, desk, ctx }) => {
			const id = sector === undefined ? desk.sector.id : sectorNamed(desk, sector);
			const all = await use.standing({ sector: id }, ctx);
			const { x, y, w, h } = boundsOf(all) ?? { x: 0, y: 0, w: 0, h: 0 };
			return {
				sector: desk.sectors.find((each) => each.id === id)?.name ?? "",
				...told(desk, all),
				bounds: { x, y, width: w, height: h },
			};
		},
	}),
	gridTool(held, {
		...scripted("place"),
		description:
			"Moves and sizes agents, notes and cells, one or many, one after the other: each `at` x and y, or beside another by its name. What you leave out " +
			"stays. Answers where they stand now and what they lie over. A person can take it back, as anything you arrange.",
		parameters: obj({
			items: arr(obj({ name: EndName, at: opt(Spot), width: opt(Extent), height: opt(Extent) }), {
				min: 1,
				max: 200,
			}),
		}),
		answers: obj({ items: arr(Item), overlaps: Overlaps }),
		run: async ({ items }, { use, desk, ctx }) => {
			const { all, ids } = await use.arrange(
				{
					kind: "place",
					items: items.map(({ name, at, ...size }) => ({
						id: endNamed(desk, name),
						...placeOf(desk, at),
						...sizeOf(size),
					})),
				},
				ctx,
			);
			return told(desk, all, ids);
		},
	}),
	gridTool(held, {
		...scripted("line_up"),
		description:
			"Puts agents, notes and cells of one sector in a `row`, a `column` or a `grid`, in the order you name them, from where the first stands or from x and y.",
		parameters: obj({
			names: arr(EndName, { min: 2, max: 200 }),
			as: oneOf("row", "column", "grid"),
			x: opt(Coordinate),
			y: opt(Coordinate),
			gap: opt(described(num({ min: 0, max: 5000 }), "Room between them.")),
		}),
		answers: obj({ items: arr(Item), overlaps: Overlaps }),
		run: async ({ names, ...line }, { use, desk, ctx }) => {
			const { all, ids } = await use.arrange(
				{ kind: "line", ids: names.map((name) => endNamed(desk, name)), ...line },
				ctx,
			);
			return told(desk, all, ids);
		},
	}),
	gridTool(held, {
		...scripted("tidy"),
		description:
			"Lays a whole sector out anew (yours when left out): in columns along the uplinks, operators first, nothing over anything.",
		parameters: obj({ sector: opt(SectorName) }),
		answers: obj({ items: arr(Item), overlaps: Overlaps }),
		run: async ({ sector }, { use, desk, ctx }) => {
			const id = sector === undefined ? desk.sector.id : sectorNamed(desk, sector);
			return told(desk, (await use.arrange({ kind: "tidy", sector: id }, ctx)).all);
		},
	}),
];

/** Those about what the people see. */
export const viewTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("views"),
		description:
			"What the people see who have the grid in front of them now: the sector, the part of it and how close (`zoom` 1 is full size), and what `sees` of it. Nobody: none.",
		parameters: obj({}),
		answers: arr(
			obj({
				person: str(),
				sector: str(),
				x: num(),
				y: num(),
				width: num(),
				height: num(),
				zoom: num(),
				sees: arr(str()),
			}),
		),
		replay: "safe",
		run: async (_args, { use, desk, ctx }) => {
			const looks = await use.look({}, ctx);
			const sectors = [...new Set(looks.map(({ sector }) => sector))];
			const standing = new Map(
				await Promise.all(sectors.map(async (id) => [id, await use.standing({ sector: id }, ctx)] as const)),
			);
			const nameOf = namesOn(desk);
			return looks.map(({ who, sector, zoom, view: { x, y, w, h } }) => ({
				person: who,
				sector: desk.sectors.find((each) => each.id === sector)?.name ?? "",
				x,
				y,
				width: w,
				height: h,
				zoom,
				sees: (standing.get(sector) ?? []).filter((one) => isLookedAt(one, { x, y, w, h })).map(nameOf),
			}));
		},
	}),
	gridTool(held, {
		...scripted("show"),
		description:
			"Moves the view of the people who have the grid in front of them: to one or several things by name, to a whole sector, or to a spot (its middle), and as " +
			"close as `zoom` says (1 is full size). Who is writing, reading or dragging something isn't moved but offered it. Everyone sees that it was you, and can go back. Answers who was moved.",
		parameters: obj({
			names: opt(arr(EndName, { min: 1, max: 200 })),
			sector: opt(SectorName),
			x: opt(Coordinate),
			y: opt(Coordinate),
			zoom: opt(num({ min: 0.1, max: 2 })),
		}),
		answers: arr(obj({ person: str(), moved: bool(), why: str() })),
		run: async ({ names = [], sector, x, y, zoom }, { use, desk, ctx }) => {
			if ((x === undefined) !== (y === undefined)) {
				throw invalid("args", "kurowire: a spot is both x and y");
			}
			const looks = await use.look(
				{
					show: {
						ids: names.map((name) => endNamed(desk, name)),
						...(sector === undefined ? {} : { sector: sectorNamed(desk, sector) }),
						...(x === undefined || y === undefined ? {} : { spot: { x, y } }),
						...(zoom === undefined ? {} : { zoom }),
					},
				},
				ctx,
			);
			return looks.map(({ who, moved, why }) => ({ person: who, moved, why }));
		},
	}),
];
