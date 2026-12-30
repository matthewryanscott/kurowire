// Whether the page has a phone's form. All that looks or works otherwise there asks here, so that it is decided once.

import { useNarrowViewport } from "@earendil-works/pi-roam/v1/web";

/** The short side of a phone's screen is less than this, however one holds it. */
const SHORT = 480;
/** By the screen, not by how low the page is: on a tablet that gets as low once its keyboard is up. */
const isTurned = (): boolean =>
	matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < SHORT;

/** By the width of the window, as Pi has it for its own pages; and on a phone that is turned, where Pi has its desktop's. */
export const usePhone = (): boolean => {
	const isNarrow = useNarrowViewport();
	return isNarrow || isTurned();
};
