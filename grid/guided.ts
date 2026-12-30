// An operator's say in what the person looks at. It asks every page that has the grid in front of somebody (`asked`): what
// they see, or that they see something else. The view goes there by itself only for who waits for that operator: whose hands
// were last in its card. To anyone else it is offered. Either way they are told who it was, and one press brings them back.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useCommand, useEvents, useMe } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { membersOf } from "../board.ts";
import { foldCrews, readCell } from "../collapsed.ts";
import { COMMANDS } from "../commands.ts";
import type { Camera } from "../geometry.ts";
import type { Read } from "../kurowire.ts";
import { guideOn } from "../phone/looks.ts";
import type { Asked, Look, Show } from "../shapes.ts";
import { guided } from "../stores/framing.ts";
import { hasDraft, useWriting, writes } from "../writing.ts";
import { putCaret } from "./caret.ts";
import { caretIn, useKeptCard } from "./kept-card.ts";
import { afterDrawing } from "./layout.ts";
import type { Scene } from "./scene.ts";
import { PATIENCE, type View } from "./view.ts";

/** When the person last did something with their hands, and in whose card: `undefined` where that was in none. */
interface Touched {
	readonly at: number;
	readonly card: string | undefined;
}

/** For how long after a touch the hands are still at it, as somebody scrolls. */
const AT_IT = 1200;
/** How long what is said of a view stays: until one had time to look around. */
const STAYS = 20_000;

const cardAt = ({ target }: Event): string | undefined =>
	target instanceof Element ? target.closest<HTMLElement>("[data-kurowire-card]")?.dataset.kurowireCard : undefined;

/** Follows the person's hands, wherever on the page they are. */
function useTouched(): RefObject<Touched> {
	const touched = useRef<Touched>({ at: Number.NEGATIVE_INFINITY, card: undefined });
	useEffect(() => {
		const onTouch = (event: Event) => {
			touched.current = { at: performance.now(), card: cardAt(event) };
		};
		// Who points at another card looks at that one. A card that comes under a pointer at rest is another matter.
		const onMove = (event: PointerEvent) => {
			const card = cardAt(event);
			const isMoved = event.movementX !== 0 || event.movementY !== 0;
			if (isMoved && card !== undefined && card !== touched.current.card) {
				onTouch(event);
			}
		};
		const kinds = ["pointerdown", "pointerup", "wheel", "gesturestart", "keydown"] as const;
		for (const kind of kinds) {
			document.addEventListener(kind, onTouch, { capture: true, passive: true });
		}
		document.addEventListener("pointermove", onMove, { capture: true, passive: true });
		return () => {
			for (const kind of kinds) {
				document.removeEventListener(kind, onTouch, { capture: true });
			}
			document.removeEventListener("pointermove", onMove, { capture: true });
		};
	}, []);
	return touched;
}

/** What opens over the page and is gone once one looks elsewhere: a menu, a list, Pi's command menu, a dialog. */
const OPEN = ":is([role=menu], [role=listbox], [role=dialog], [role=alertdialog], [data-command-menu])";
const isAnythingOpen = () => [...document.querySelectorAll(OPEN)].some((each) => each.checkVisibility());

/** Why the view isn't moved for the operator, in words for it; `""`: the person waits for what it does. */
function whyNot(operator: SessionId, { at, card }: Touched, isBusy: boolean, isLarge: boolean): string {
	if (isBusy) {
		return "They are moving something.";
	}
	if (isLarge || isAnythingOpen() || document.getSelection()?.isCollapsed === false) {
		return "They have something open or selected.";
	}
	if (hasDraft()) {
		return "They are writing.";
	}
	return card !== operator || performance.now() - at < AT_IT ? "They are looking at something else." : "";
}

/** What `show` is about, in a few words. */
function whatOf({ ids, sector, spot }: Show, { now }: Scene): string {
	const { agents, cells, groups, pins, sectors } = now().data;
	const [only] = ids;
	if (ids.length > 1) {
		return `${ids.length} cards`;
	}
	const one = [...agents, ...cells, ...pins, ...groups].find(({ id }) => id === only)?.name;
	return (
		one ?? (spot === undefined ? (sectors.find(({ id }) => id === sector)?.name ?? "a sector") : "a spot on the grid")
	);
}

/** Moves the view to what `show` says: nothing is selected, opened or written in by it. Whose crews it unfolded for that. */
function guide(scene: Scene, { unfold }: View, show: Show): readonly string[] {
	const { boxes, camera, now, setSector } = scene;
	const { sector, ids } = show;
	const unfolded = unfold(ids.flatMap((id) => [id, ...membersOf(now().data, id).map((agent): string => agent.id)]));
	setSector(sector);
	const go = (frames: number): void => {
		const all = boxes.all();
		const some = ids.length === 0 ? all : all.filter(({ id }) => ids.includes(id));
		const isThere = now().sector === sector && some.length >= ids.length;
		if (isThere && now().isPhone) {
			guideOn(scene, some, show.spot);
			return;
		}
		const to = isThere ? guided(some, camera, show) : undefined;
		if (to !== undefined) {
			camera.glide(to);
		} else if (!isThere && frames > 0) {
			requestAnimationFrame(() => go(frames - 1));
		}
	};
	requestAnimationFrame(() => go(PATIENCE));
	return unfolded;
}

/** Where the person looked before operators moved their view, and since when they look elsewhere. */
interface Before {
	readonly sector: string;
	readonly camera: Camera;
	readonly at: number;
	/** The sector they were brought to. */
	readonly to: string;
	/** Whose crews were unfolded on the way. */
	readonly unfolded: readonly string[];
}

/** What of the page counts for whether its view may be moved, as it is drawn. */
interface Seen {
	readonly view: View;
	readonly isBusy: () => boolean;
	readonly sector: string;
	/** The card shown large. */
	readonly focused: string | undefined;
	readonly kept: string | undefined;
}

/** Moves the view for an operator (`move`), and back. */
function useMoves(scene: Scene, touched: RefObject<Touched>, { view, sector, focused, kept }: Seen) {
	const { camera, now, say, setFocused, setKept, setSector } = scene;
	const [before, setBefore] = useState<Before>();
	/** What is said of a view is pressed later than it is said. */
	const latest = useRef({ before, focused });
	useLayoutEffect(() => {
		latest.current = { before, focused };
	});
	// Gone on to another sector by themselves, they have no use for the way back.
	if (before !== undefined && before.to !== sector) {
		setBefore(undefined);
	}
	const back = (to: Before) => {
		setBefore(undefined);
		if (!now().data.sectors.some(({ id, state }) => id === to.sector && state === "ready")) {
			say("The sector you came from is closed now");
			return;
		}
		setSector(to.sector);
		foldCrews(to.unfolded, true);
		// Another sector opens first.
		afterDrawing(() => camera.glide(to.camera));
		// In the place of the word on where they were brought to.
		say("Back where you were", { about: "view" });
	};
	/** Has them write on in the card of `id`, which they had open large. */
	const writeOn = (id: string) => {
		if (!writes() || document.activeElement?.closest("[data-kurowire-large]") === null) {
			return;
		}
		const cell = now().data.agents.find((agent) => agent.id === id)?.cell ?? undefined;
		if (cell !== undefined) {
			readCell(cell, id);
		}
		setKept(cell ?? id);
		putCaret(scene, id);
	};
	const move = (show: Show, by: string) => {
		const { before: last, focused: large } = latest.current;
		// Moved again before they touched anything, they still want to go back to where they were themselves.
		const from =
			last !== undefined && touched.current.at < last.at
				? last
				: { sector: now().sector, camera: camera.value, at: performance.now(), unfolded: [] };
		if (large === undefined) {
			setKept(caretIn());
		} else {
			setFocused(undefined);
			writeOn(large);
		}
		const to = { ...from, to: show.sector, unfolded: [...from.unfolded, ...guide(scene, view, show)] };
		setBefore(to);
		say(`${by} moved your view to ${whatOf(show, scene)}`, {
			undo: () => back(to),
			act: "Back",
			about: "view",
			stays: STAYS,
		});
	};
	useKeptCard(kept, scene, () => {
		if (before !== undefined) {
			back(before);
		}
	});
	return { before, move, back };
}

export function useGuided(read: Read | undefined, scene: Scene, seen: Seen): void {
	const me = useMe();
	const touched = useTouched();
	const { camera, now, say } = scene;
	const { before, move, back } = useMoves(scene, touched, seen);
	const tell = (asked: string, { moved, why }: Pick<Look, "moved" | "why">) => {
		const { zoom } = camera.value;
		const who = me?.kind === "person" ? me.name : "Somebody";
		const look = { who, sector: now().sector, view: camera.view(), zoom, moved, why };
		// One that isn't heard any more has gone on without it.
		void read?.seen({ asked, look }, BACKGROUND_CONTEXT).catch(() => undefined);
	};
	const onAsked = ({ id, operator, by, show }: Asked) => {
		// Behind another page or window nobody looks.
		if (camera.size.width === 0 || document.visibilityState !== "visible") {
			return;
		}
		if (show === undefined) {
			tell(id, { moved: false, why: "" });
			return;
		}
		const why = whyNot(operator, touched.current, seen.isBusy(), seen.focused !== undefined);
		// Said before it is done: a slow page takes its time for that.
		tell(id, why === "" ? { moved: true, why } : { moved: false, why: `${why} It was offered to them.` });
		if (why === "") {
			move(show, by);
			return;
		}
		say(`${by} wants to show you ${whatOf(show, scene)}`, {
			undo: () => move(show, by),
			act: "Show",
			about: "view",
			stays: STAYS,
		});
	};
	useEvents(read?.asked, ({ value }) => onAsked(value));
	const writing = useWriting();
	useCommand(COMMANDS.viewBack, before === undefined || writing ? undefined : () => back(before));
}
