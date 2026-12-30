// Some browsers tell a page in a frame nothing of the keyboard: Safari doesn't, inside Radius's page. No keyboard of a phone
// that is held upright reaches higher than the middle of the screen. So while one writes in a sheet there, all of it stands
// in the upper half, with the button that sends it.

import { isTold } from "../phone/riding.ts";
import { focused } from "../writing.ts";

/** So long one waits for a word about the keyboard: none comes after that. */
const UNTOLD_MS = 350;
const FIELD = "input:not([type=checkbox], [type=radio]), textarea, [contenteditable]";
const HALF = "--covered";

/** Whether the page got lower while somebody wrote: then it is told, if later than that the first time. */
let isHeard = false;

/** As the `ref` of a sheet's view: follows whether one writes in it. */
export function keepsClear(view: HTMLElement | null): (() => void) | undefined {
	if (view === null || isHeard || isTold() || !matchMedia("(pointer: coarse)").matches) {
		return undefined;
	}
	let wait: ReturnType<typeof setTimeout> | undefined;
	const writesHere = (): boolean => {
		const field = focused();
		return field?.matches(FIELD) === true && view.contains(field);
	};
	const place = () => {
		const isHalf = writesHere() && !isHeard && innerHeight > innerWidth;
		view.style.setProperty(HALF, isHalf ? "50dvh" : "0px");
	};
	const look = () => {
		clearTimeout(wait);
		// One goes from field to field with the keyboard up: it is the same all the while.
		wait = setTimeout(place, UNTOLD_MS);
	};
	const hear = () => {
		isHeard ||= writesHere();
		clearTimeout(wait);
		place();
	};
	view.addEventListener("focusin", look);
	view.addEventListener("focusout", look);
	addEventListener("resize", hear);
	return () => {
		clearTimeout(wait);
		removeEventListener("resize", hear);
		view.removeEventListener("focusin", look);
		view.removeEventListener("focusout", look);
	};
}
