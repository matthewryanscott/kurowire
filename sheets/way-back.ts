// The phone's own way back closes a sheet: each is a step in the page's history, by Pi's `useSheet`.

import { useSheet } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useInsertionEffect, useLayoutEffect, useRef } from "react";

/** `onClose`: as for a frame. One that stays though the history has left it gets a step of its own again. */
export function useWayBack(onClose: () => unknown): void {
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
					if (!isGone.current && close.current() === false) {
						enter();
					}
				},
			});
		enter();
	}, [open]);
}
