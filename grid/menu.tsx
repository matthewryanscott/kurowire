// What a right click offers: the menu of what it is on, or the grid's own.

import { ContextMenu } from "@earendil-works/elanor-react";
import { type MouseEvent, useState } from "react";
import { sameLink } from "../board.ts";
import { onCrossing, type Point } from "../geometry.ts";
import { useKurowire } from "../kurowire.ts";
import { AgentItems, CellItems, GridItems, GroupItems, KeyItem, LinkItems, PinItems } from "../menus.tsx";
import { byFinger } from "../press.ts";
import { isHeldText } from "./finger.ts";
import { lands } from "./focus.ts";
import { pointAt, type Scene } from "./scene.ts";

/** What the menu is for, and where on the grid it was asked for. */
interface Asked {
	readonly on: "grid" | "link" | "card" | "cell" | "group";
	readonly id: string;
	readonly at: Point;
}

/** Where the browser's own menu stays: copy, look up, paste. A list that scrolls is no text. */
const OWN =
	"[data-kurowire-scrolls]:not([data-kurowire-list]), input, textarea, [data-kurowire-solid]:not([data-kurowire-link])";

/** What was pressed, by the handles its elements have. */
function pressedAt(target: Element): Pick<Asked, "on" | "id"> {
	const of = (name: string) => target.closest<HTMLElement>(`[data-kurowire-${name}]`)?.dataset;
	const link = of("link")?.kurowireLink;
	if (link !== undefined) {
		return { on: "link", id: link };
	}
	const card = of("card")?.kurowireCard ?? of("member-id")?.kurowireMemberId ?? of("note-id")?.kurowireNoteId;
	if (card !== undefined) {
		return { on: "card", id: card };
	}
	const group = of("group")?.kurowireGroup;
	if (group !== undefined) {
		return { on: "group", id: group };
	}
	const cell = of("cell")?.kurowireCell;
	return cell === undefined ? { on: "grid", id: "" } : { on: "cell", id: cell };
}

/** Whether the browser asks by itself, as a finger is held: the grid does once that is lifted (`finger.ts`). */
const isOfBrowser = ({ nativeEvent }: MouseEvent): boolean =>
	nativeEvent.isTrusted && nativeEvent instanceof PointerEvent && nativeEvent.pointerType === "touch";

/** Whether the browser's own menu is for what is there. Held by a finger, a note's text is its card. */
const isOwn = (target: Element): boolean => target.closest(OWN) !== null && !(byFinger() && isHeldText(target));

/** What the menu is for now, and what takes a right click on the stage. */
export function useMenu(scene: Scene) {
	const [asked, setAsked] = useState<Asked>({ on: "grid", id: "", at: { x: 0, y: 0 } });
	const { now, setSelected } = scene;
	const ask = (event: MouseEvent): void => {
		const { target } = event;
		if (isOfBrowser(event) && target instanceof Element && !isOwn(target)) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		if (!(lands(event) && target instanceof Element) || isOwn(target)) {
			event.stopPropagation();
			return;
		}
		const { on, id } = pressedAt(target);
		if (on !== "grid" && on !== "link" && !now().selected.has(id)) {
			setSelected(new Set([id]));
		}
		setAsked({ on, id, at: pointAt(scene, event) });
	};
	return { asked, ask };
}

/** The items for what was pressed. What is gone meanwhile has the grid's. */
export function MenuItems({
	asked: { on, id, at },
	fit,
	tidy,
}: {
	readonly asked: Asked;
	readonly fit: () => void;
	readonly tidy: () => void;
}) {
	const { data } = useKurowire();
	const agent = on === "card" ? data.agents.find((each) => each.id === id) : undefined;
	if (agent !== undefined) {
		return <AgentItems agent={agent} menu={ContextMenu} />;
	}
	const pin = on === "card" ? data.pins.find((each) => each.id === id) : undefined;
	if (pin !== undefined) {
		return <PinItems menu={ContextMenu} pin={pin} />;
	}
	const group = on === "group" ? data.groups.find((each) => each.id === id) : undefined;
	if (group !== undefined) {
		return <GroupItems group={group} menu={ContextMenu} />;
	}
	const cell = on === "cell" ? data.cells.find((each) => each.id === id) : undefined;
	if (cell !== undefined) {
		return <CellItems cell={cell} menu={ContextMenu} />;
	}
	const [a = "", b = ""] = id.split(" ");
	const link = on === "link" ? data.links.find((each) => sameLink(each, a, b)) : undefined;
	if (link !== undefined) {
		return <LinkItems link={link} menu={ContextMenu} />;
	}
	return (
		<GridItems
			at={onCrossing(at)}
			extra={
				<>
					<KeyItem keys="tidy" menu={ContextMenu} onClick={tidy}>
						Tidy up
					</KeyItem>
					<KeyItem keys="fit" menu={ContextMenu} onClick={fit}>
						Fit the sector
					</KeyItem>
				</>
			}
			menu={ContextMenu}
		/>
	);
}
