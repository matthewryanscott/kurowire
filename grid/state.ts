// How a person looks at the grid and uses it: theirs alone, and gone with the page but for the sector.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type Ask, folders } from "../folders.ts";
import type { Data, Dialog, Tool } from "../kurowire.ts";
import type { usePlace } from "../phone/place.ts";
import { CORE } from "../shapes.ts";
import { useCamera } from "../stores/camera.ts";
import { MarkStore } from "./marks.tsx";
import { NONE, type Scene, type Setters } from "./scene.ts";
import { lastSector } from "./stage.ts";
import type { View } from "./view.ts";

/** Whether what one points with is a finger, and nothing finer: that moves the grid by itself, and has no use for the hand. */
const FINGER = matchMedia("(pointer: coarse)");
const onPointers = (listener: () => void) => {
	FINGER.addEventListener("change", listener);
	return () => FINGER.removeEventListener("change", listener);
};

/** The sector card `id` is in; `undefined`: it isn't on the grid. */
const sectorOf = ({ agents, cells, groups, pins }: Data, id: string | undefined): string | undefined =>
	id === undefined ? undefined : [...agents, ...cells, ...groups, ...pins].find((each) => each.id === id)?.sector;

/** `place`: the card that is open over the grid, and how to open another. */
export function useGridState(
	grid: string,
	data: Data,
	{
		isPhone,
		place: [focused, setFocused],
	}: { readonly isPhone: boolean; readonly place: ReturnType<typeof usePlace> },
) {
	const [left, setSector] = useState(() => lastSector(grid) ?? CORE);
	const [picks, setSelected] = useState(NONE);
	const [isPicking, setPicking] = useState(false);
	const [chosenTool, setTool] = useState<Tool>("select");
	const isFinger = useSyncExternalStore(onPointers, () => FINGER.matches);
	const tool = isFinger ? "select" : chosenTool;
	const [dialog, setDialog] = useState<Dialog>();
	const [picked, setPicked] = useState<string>();
	const [hinting, setHinting] = useState<string>();
	const [kept, setKept] = useState<string>();
	const [marks] = useState(() => new MarkStore());
	// Inside a card one is in its sector, wherever one came from, and wherever somebody moves it.
	const around = isPhone ? sectorOf(data, focused) : undefined;
	if (around !== undefined && around !== left) {
		setSector(around);
	}
	const wanted = around ?? left;
	const sector = data.sectors.some(({ id }) => id === wanted) ? wanted : CORE;
	// Whom one is with on a phone is who is chosen: Pi's sidebar marks them, and their conversation stays awake.
	const inside = useMemo(() => (focused === undefined ? NONE : new Set([focused])), [focused]);
	const selected = isPhone && !(isPicking && focused === undefined) ? inside : picks;
	const set: Setters = {
		setSector,
		setSelected,
		setPicking,
		setTool,
		setDialog,
		setFocused,
		setPicked,
		setHinting,
		setKept,
		mark: marks.mark,
	};
	return { sector, selected, isPicking, tool, dialog, focused, picked, hinting, kept, marks, set };
}

/** Does what the sidebar asks this grid for, once the grid has what it names. */
export function useAsked(grid: string, data: Data, scene: Scene, view: View): void {
	useEffect(() => folders.serve(grid, (asked) => doAsked(asked, data, scene, view)), [grid, data, scene, view]);
}

/** Does what is asked; whether what it names is there. */
function doAsked(
	{ add, card: cardId, cell: cellId, sector }: Ask,
	{ agents, cells, pins }: Data,
	scene: Scene,
	view: View,
): boolean {
	const { setDialog, setFocused } = scene;
	const card = [...agents, ...pins].find(({ id }) => id === cardId);
	const cell = cells.find(({ id }) => id === cellId);
	if ((cardId !== undefined && card === undefined) || (cellId !== undefined && cell === undefined)) {
		return false;
	}
	if (card !== undefined) {
		goTo(card, scene, view);
		return true;
	}
	setFocused(undefined);
	if (sector !== undefined) {
		view.show(sector);
	}
	if (add !== undefined) {
		setDialog(
			add === "note" ? { kind: "note" } : { kind: "agent", ...(cell === undefined ? {} : { cell: cell.id }) },
		);
	} else if (cell !== undefined) {
		view.showCell(cell);
	}
	return true;
}

/** Shows `card`; on a phone one steps into it. */
function goTo(
	{ id, sector }: { readonly id: string; readonly sector: string },
	{ now, setFocused }: Scene,
	view: View,
) {
	if (now().isPhone) {
		// What was pressed in the sidebar is a link to the grid, too, and that is the map: it is followed first.
		setTimeout(setFocused, 0, id);
	} else {
		view.show(sector, id);
	}
}

/** Tells the sidebar what is selected here, while this grid is the one on the page: it marks those agents. */
export function useChosen(grid: string, selected: ReadonlySet<string>, { camera }: Scene): void {
	const onPage = useCamera(camera, ({ size }) => size.width > 0);
	useEffect(() => {
		if (onPage) {
			folders.choose({ grid, ids: selected });
		}
	}, [onPage, grid, selected]);
}
