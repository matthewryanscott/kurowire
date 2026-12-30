// Pi gets its colours for code ready as a page draws its first conversation. Safari, Pi's Mac app and every browser on an
// iPhone need most of a second for it, and the page stands still meanwhile. On a grid that would be as somebody goes to write
// to the first agent. So it is done before: soon after the grid is there, once nobody moves anything.

import { useWarmCodeColors } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

/** How long nobody has done anything by then. */
const CALM_MS = 400;
const DOES = ["pointermove", "pointerdown", "wheel", "keydown"] as const;

function Ready() {
	useWarmCodeColors();
	return null;
}

export function CodeColors() {
	const [isCalm, setCalm] = useState(false);
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const over = new AbortController();
		const wait = () => {
			clearTimeout(timer);
			timer = setTimeout(() => {
				over.abort();
				setCalm(true);
			}, CALM_MS);
		};
		for (const what of DOES) {
			globalThis.addEventListener(what, wait, { capture: true, passive: true, signal: over.signal });
		}
		wait();
		return () => {
			over.abort();
			clearTimeout(timer);
		};
	}, []);
	return isCalm ? <Ready /> : null;
}
