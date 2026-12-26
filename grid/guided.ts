// An operator's say in what the person looks at. It asks every page that has the grid in front of somebody (`asked`): what
// they see, or that they see something else. The view goes there unless they write, drag or read just now: then it is only
// offered. Either way they are told who it was, and one press brings them back.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useCommand, useEvents, useMe } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useRef, useState } from "react";
import { membersOf } from "../board.ts";
import { COMMANDS } from "../commands.ts";
import type { Camera } from "../geometry.ts";
import type { Read } from "../kurowire.ts";
import type { Asked, Look, Show } from "../shapes.ts";
import { guided } from "../stores/framing.ts";
import { hasDraft, useWriting } from "../writing.ts";
import { afterDrawing } from "./layout.ts";
import type { Scene } from "./scene.ts";
import { PATIENCE, type View } from "./view.ts";

/** When the person last did something with their hands, and in whose card: `undefined` where that was in none. */
interface Touched {
	readonly at: number;
	readonly card: string | undefined;
}

/**
 * For how long after that they are taken to read what they see. Less where they just wrote to the operator that asks: they
 * wait for what it does.
 */
const READS = { others: 30_000, asked: 1200 };
/** A view on its way is told once it is there; what is said of it stays until one had time to look around. */
const ARRIVES = 450;
const STAYS = 20_000;

/** Follows the person's hands on the grid at `root`. */
function useTouched(root: RefObject<HTMLElement | null>): RefObject<Touched> {
	const touched = useRef<Touched>({ at: Number.NEGATIVE_INFINITY, card: undefined });
	useEffect(() => {
		const element = root.current;
		const onTouch = ({ target }: Event) => {
			const card = target instanceof Element ? target.closest<HTMLElement>("[data-kurowire-card]") : null;
			touched.current = { at: performance.now(), card: card?.dataset.kurowireCard };
		};
		const kinds = ["pointerdown", "pointerup", "wheel", "keydown"] as const;
		for (const kind of kinds) {
			element?.addEventListener(kind, onTouch, { capture: true, passive: true });
		}
		return () => {
			for (const kind of kinds) {
				element?.removeEventListener(kind, onTouch, { capture: true });
			}
		};
	}, [root]);
	return touched;
}

/** What the person does that moving the view would take them from, in an agent's words; `""`: nothing. */
function busyWith(operator: SessionId, { at, card }: Touched, isBusy: () => boolean, isOpen: boolean): string {
	if (isBusy()) {
		return "They are moving something.";
	}
	if (hasDraft()) {
		return "They are writing.";
	}
	const isSelecting = document.getSelection()?.isCollapsed === false;
	const reads = card === operator ? READS.asked : READS.others;
	return isOpen || isSelecting || performance.now() - at < reads ? "They are reading or working on the grid." : "";
}

/** What `show` is about, in a few words. */
function whatOf({ ids, sector, spot }: Show, { now }: Scene): string {
	const { agents, cells, pins, sectors } = now().data;
	const [only] = ids;
	if (ids.length > 1) {
		return `${ids.length} cards`;
	}
	const one = [...agents, ...cells, ...pins].find(({ id }) => id === only)?.name;
	return (
		one ?? (spot === undefined ? (sectors.find(({ id }) => id === sector)?.name ?? "a sector") : "a spot on the grid")
	);
}

/** Moves the view to what `show` says: nothing is selected, opened or written in by it. */
function guide({ boxes, camera, now, setSector }: Scene, { unfold }: View, show: Show): void {
	const { sector, ids } = show;
	unfold(ids.flatMap((id) => [id, ...membersOf(now().data, id).map((agent): string => agent.id)]));
	if (sector !== now().sector) {
		setSector(sector);
	}
	const go = (frames: number): void => {
		const all = boxes.all();
		const some = ids.length === 0 ? all : all.filter(({ id }) => ids.includes(id));
		const isThere = now().sector === sector && some.length >= ids.length;
		const to = isThere ? guided(some, camera, show) : undefined;
		if (to !== undefined) {
			camera.glide(to);
		} else if (!isThere && frames > 0) {
			requestAnimationFrame(() => go(frames - 1));
		}
	};
	requestAnimationFrame(() => go(PATIENCE));
}

export function useGuided(
	root: RefObject<HTMLElement | null>,
	read: Read | undefined,
	scene: Scene,
	{ view, isBusy, isOpen }: { readonly view: View; readonly isBusy: () => boolean; readonly isOpen: boolean },
): void {
	const me = useMe();
	const touched = useTouched(root);
	const { camera, now, say, setSector } = scene;
	/** Where the person looked before operators moved their view, until they are back there. */
	const [before, setBefore] = useState<{ readonly sector: string; readonly camera: Camera; readonly at: number }>();
	const back = (to: NonNullable<typeof before>) => {
		setBefore(undefined);
		setSector(to.sector);
		// Another sector opens first.
		afterDrawing(() => camera.glide(to.camera));
	};
	const move = (show: Show, by: string) => {
		// Moved again before they touched anything, they still want to go back to where they were themselves.
		const from =
			before !== undefined && touched.current.at < before.at
				? before
				: { sector: now().sector, camera: camera.value, at: performance.now() };
		setBefore(from);
		guide(scene, view, show);
		say(`${by} moved your view to ${whatOf(show, scene)}`, {
			undo: () => back(from),
			act: "Back",
			about: "view",
			stays: STAYS,
		});
	};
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
		const why = busyWith(operator, touched.current, isBusy, isOpen);
		if (why === "") {
			move(show, by);
			setTimeout(() => tell(id, { moved: true, why }), ARRIVES);
			return;
		}
		say(`${by} wants to show you ${whatOf(show, scene)}`, {
			undo: () => move(show, by),
			act: "Show",
			about: "view",
			stays: STAYS,
		});
		tell(id, { moved: false, why: `${why} It was offered to them.` });
	};
	useEvents(read?.asked, ({ value }) => onAsked(value));
	const writing = useWriting();
	useCommand(COMMANDS.viewBack, before === undefined || writing ? undefined : () => back(before));
}
