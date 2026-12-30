// Whether the page has a phone's form. All that looks or works otherwise there asks here, so that it is decided once.

import { useNarrowViewport } from "@earendil-works/pi-roam/v1/web";

/** As Pi has it for its own pages: by the width of the window. */
export const usePhone = (): boolean => useNarrowViewport();
