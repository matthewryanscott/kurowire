// What an operator does with the grid as a surface, which it can't see: it is told where everything stands, says where
// things go by their names, and shows the person something.

import { arr, bool, described, invalid, num, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { checkEdge, overlapsOf } from "../board/arranging.ts";
import { boundsOf, isLookedAt } from "../geometry.ts";
import { Coordinate, type Desk, Height, Name, type Standing, Width } from "../shapes.ts";
import { EndName, endNamed, SectorName, sectorNamed } from "./names.ts";
import { gridTool, type Held, scripted } from "./on-grid.ts";

/** Where something goes, as an agent says it. */
export const Spot = obj({
	x: opt(num()),
	y: opt(num()),
	beside: opt(Name),
	side: opt(oneOf("right", "left", "below", "above")),
	gap: opt(num()),
});
type Spot = Static<typeof Spot>;

/** The same as an option of a tool that adds something. */
export const At = opt(
	described(Spot, "Where it goes: x and y, or `beside` something by its name (right of it where no `side` is said)."),
);

/** `at` as the grid takes it. */
export function placeOf(desk: Desk, at: Spot | undefined) {
	const { x, y, beside, side = "right", gap } = at ?? {};
	if (beside !== undefined) {
		return { beside: { id: endNamed(desk, beside), side, ...(gap === undefined ? {} : { gap: Math.max(0, gap) }) } };
	}
	if ((x === undefined) !== (y === undefined)) {
		throw invalid("args", "kurowire: a spot is both x and y");
	}
	if (x === undefined || y === undefined) {
		return {};
	}
	checkEdge([{ x, y }]);
	return { x, y };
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
	kind: oneOf("agent", "note", "cell", "group"),
	x: num(),
	y: num(),
	width: num(),
	height: num(),
	/** Who is in a cell. */
	agents: arr(str()),
	/** Which notes are in a group. */
	notes: arr(str()),
});
const Overlaps = arr(arr(str()));

/** What each thing is called: a note by its document, as the agent is told it. */
function namesOn(desk: Desk): (one: Pick<Standing, "id" | "name">) => string {
	const names = new Map<string, string>(
		[desk.me, ...desk.peers, ...desk.cells, ...desk.notes, ...desk.groups].map(({ id, name }) => [id, name]),
	);
	return ({ id, name }) => names.get(id) ?? name;
}

/** `all` that stands in a sector as an agent reads it, or of it only what `ids` name; and what lies over that. */
function told(desk: Desk, all: readonly Standing[], ids = all.map(({ id }) => id)) {
	const nameOf = namesOn(desk);
	const called = (id: string) => nameOf(all.find((each) => each.id === id) ?? { id, name: "?" });
	const notes = new Map<string, string>(desk.notes.map(({ id, name }) => [id, name]));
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
				notes: (each.notes ?? []).flatMap((id) => notes.get(id) ?? []),
			})),
		overlaps: overlapsOf(all)
			.filter((pair) => pair.some((id) => ids.includes(id)))
			.map((pair) => pair.map(called)),
	};
}

/** What the numbers are in, wherever some are given. */
const UNITS =
	"One unit is a pixel on the person's screen at zoom 1; an agent's card is 420 by 520, or 420 by 340 for one you spawned. x grows to the right, y down.";

export const arrangingTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("layout"),
		description:
			`Where everything in a sector stands (yours when left out): each agent, note, cell and group of notes with its place and size, what lies over what, and what all of it takes. x and y are its upper left corner. ${UNITS} ` +
			"An agent in a cell is a row of it, and so is a note in a group: the cell or the group has the place. A cell is as large as what is in it. What is joined to what is in `overview`.",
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
			"Moves and sizes agents, notes, groups and cells, one or many, one after the other: each `at` x and y (its upper left corner), or `beside` another by its name, " +
			`where there is room: right of it where no \`side\` is said, and with room for uplinks where no \`gap\` is. What you leave out stays. ${UNITS} ` +
			"Answers where they stand now and what they lie over. A person can take it back, as anything you arrange.",
		parameters: obj({
			items: arr(obj({ name: EndName, at: opt(Spot), width: opt(Width), height: opt(Height) }), {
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
			"Puts agents, notes, groups and cells of one sector in a `row`, a `column` or a `grid`, in the order you name them, from where the first stands or from x and y.",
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
				x: Math.round(x),
				y: Math.round(y),
				width: Math.round(w),
				height: Math.round(h),
				zoom: Number(zoom.toFixed(2)),
				sees: (standing.get(sector) ?? []).filter((one) => isLookedAt(one, { x, y, w, h })).map(nameOf),
			}));
		},
	}),
	gridTool(held, {
		...scripted("show"),
		description:
			"Moves the view of the people who have the grid in front of them: to one or several things by name, to a whole sector, or to a spot (its middle, in units: one is a pixel at zoom 1), " +
			"as close as `zoom` says. Only who waits for you in your own card is moved; anyone else is offered it. They see that it was you, and can go back. Answers who was moved.",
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
