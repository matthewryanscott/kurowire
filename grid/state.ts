// How a person looks at the grid and uses it: theirs alone, and gone with the page but for the sector.

import { useEffect, useState, useSyncExternalStore } from "react";
import { type Ask, folders } from "../folders.ts";
import type { Data, Dialog, Tool } from "../kurowire.ts";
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

export function useGridState(grid: string) {
	const [sector, setSector] = useState(() => lastSector(grid) ?? CORE);
	const [selected, setSelected] = useState(NONE);
	const [picks, setTool] = useState<Tool>("select");
	const isFinger = useSyncExternalStore(onPointers, () => FINGER.matches);
	const tool = isFinger ? "select" : picks;
	const [dialog, setDialog] = useState<Dialog>();
	const [focused, setFocused] = useState<string>();
	const [picked, setPicked] = useState<string>();
	const [hinting, setHinting] = useState<string>();
	const [kept, setKept] = useState<string>();
	const [marks] = useState(() => new MarkStore());
	const set: Setters = {
		setSector,
		setSelected,
		setTool,
		setDialog,
		setFocused,
		setPicked,
		setHinting,
		setKept,
		mark: marks.mark,
	};
	return { sector, selected, tool, dialog, focused, picked, hinting, kept, marks, set };
}

/** Does what the sidebar asks this grid for, once the grid has what it names. */
export function useAsked(grid: string, data: Data, scene: Scene, view: View): void {
	useEffect(() => folders.serve(grid, (asked) => doAsked(asked, data, scene, view)), [grid, data, scene, view]);
}

/** Does what is asked; whether what it names is there. */
function doAsked(
	{ add, card: cardId, cell: cellId, sector }: Ask,
	{ agents, cells, pins }: Data,
	{ setDialog, setFocused }: Scene,
	{ show, showCell }: View,
): boolean {
	const card = [...agents, ...pins].find(({ id }) => id === cardId);
	const cell = cells.find(({ id }) => id === cellId);
	if ((cardId !== undefined && card === undefined) || (cellId !== undefined && cell === undefined)) {
		return false;
	}
	if (card !== undefined) {
		show(card.sector, card.id);
		return true;
	}
	setFocused(undefined);
	if (sector !== undefined) {
		show(sector);
	}
	if (add !== undefined) {
		setDialog(
			add === "note" ? { kind: "note" } : { kind: "agent", ...(cell === undefined ? {} : { cell: cell.id }) },
		);
	} else if (cell !== undefined) {
		showCell(cell);
	}
	return true;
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
