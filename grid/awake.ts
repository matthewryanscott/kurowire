// Lets go of a conversation once nobody is with it any more: it goes back to its end as still text, and Pi ends its agent's
// process some minutes later. One that an agent works in is none of this: it stays.

import { useEffect } from "react";
import { answersPi, writes } from "../writing.ts";
import type { Scene } from "./scene.ts";

const LOOK_MS = 2000;
/** How long nobody was with it. */
const LEFT_MS = 12_000;

/** Whether somebody is with the conversation on `card`: points at it, writes in it or has begun to, or has words of it selected. */
function isWith(card: HTMLElement): boolean {
	const words = document.getSelection();
	const at = words?.isCollapsed === false ? words.anchorNode : null;
	const isWriting = (writes() && card.contains(document.activeElement)) || answersPi(card);
	return card.matches(":hover") || isWriting || card.contains(at);
}

/** Whom somebody asked for, and since when nobody is with each. */
class LeftAlone {
	readonly #since = new Map<string, number>();

	/** Whether nobody has been with `id` for long by now; `isAlone`: nobody is just now. */
	isLong(id: string, isAlone: boolean): boolean {
		const since = this.#since.get(id) ?? performance.now();
		const isLong = isAlone && performance.now() - since >= LEFT_MS;
		if (isAlone && !isLong) {
			this.#since.set(id, since);
		} else {
			this.#since.delete(id);
		}
		return isLong;
	}
}

export function useLeftAlone({ awake, now, stage }: Scene): void {
	useEffect(() => {
		const left = new LeftAlone();
		const isAlone = (id: string): boolean => {
			const card = stage.current?.querySelector<HTMLElement>(`[data-kurowire-card="${CSS.escape(id)}"]`);
			return !(card && (now().selected.has(id) || isWith(card)));
		};
		const timer = setInterval(() => {
			for (const id of awake.all()) {
				if (left.isLong(id, isAlone(id))) {
					awake.leave(id);
				}
			}
		}, LOOK_MS);
		return () => clearInterval(timer);
	}, [awake, now, stage]);
}
