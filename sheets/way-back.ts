// The phone's own way back closes a sheet: each is a step in the page's history, by Pi's `useSheet`. All that are open are
// one step there, so the way back would close all of them. It leads to the one below: that takes a step of its own again.

import { useSheet } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useInsertionEffect, useLayoutEffect, useRef } from "react";

/** Those that are open, Pi's own too, the topmost last; not one that only goes down still. */
const OPEN = '[role="dialog"][data-open]:not([inert] *)';
const isTop = (sheet: HTMLElement | null): boolean => [...document.querySelectorAll(OPEN)].at(-1) === sheet;

/** `onClose`: as for a frame. One that stays though the history has left it gets a step of its own again. */
export function useWayBack(sheet: RefObject<HTMLElement | null>, onClose: () => unknown): void {
	const { open } = useSheet();
	const close = useRef(onClose);
	const isGone = useRef(false);
	useInsertionEffect(() => {
		close.current = onClose;
	});
	// Before Pi lets go of the step as the sheet goes: that isn't somebody going back.
	useLayoutEffect(() => {
		isGone.current = false;
		return () => {
			isGone.current = true;
		};
	}, []);
	useEffect(() => {
		const enter = () =>
			open("sheet", {
				ended: () => {
					if (!isGone.current && (!isTop(sheet.current) || close.current() === false)) {
						enter();
					}
				},
			});
		enter();
	}, [open, sheet]);
}
