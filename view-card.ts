// Public names and route only. Pi loads the optional page and checks each reader's access.
import type { ViewId } from "@earendil-works/pi-roam/v1";

export const VIEW_KIND = "matthewryanscott.databases.view";
export const RESULTS = "matthewryanscott.databases.results" as ViewId;
export const PREVIEW = ["preview"] as const;
