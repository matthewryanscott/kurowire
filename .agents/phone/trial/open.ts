// Opens the trial for a browser that is driven, in the form that is asked for.

import type { BrowserContext, Page } from "playwright-core";

/** Where it is given out: another place while one tries something beside the one people use. */
const AT = process.env.TRIAL ?? "http://localhost:4390";
/** In a page of its own; or inside Radius's page, as that is, or as it would be if it told of the keyboard. */
export type Form = "alone" | "radius" | "told";
const PAGES: Readonly<Record<Form, string>> = { alone: "trial.html", radius: "radius.html", told: "radius-told.html" };
/** What is left of a phone's screen: all of it from the home screen, less in a browser with its bars. */
export const HEIGHTS: Readonly<Record<Form, number>> = { alone: 844, radius: 662, told: 662 };

/**
 * The trial in `form`, as one page: in a frame, what is looked for is looked for in there, and fingers, keys and pictures are
 * those of the page around it, which is as large.
 */
export async function openTrial(context: BrowserContext, form: Form, query = ""): Promise<Page> {
	const page = await context.newPage();
	await page.goto(`${AT}/${PAGES[form]}?quiet&${query}`);
	if (form === "alone") {
		await page.locator("[data-card], h1").first().waitFor();
		return page;
	}
	await page.frameLocator("iframe").locator("[data-card], h1").first().waitFor();
	const [, frame] = page.frames();
	return new Proxy(page, {
		get(whole, key) {
			const from = frame !== undefined && key in frame ? frame : whole;
			const value: unknown = Reflect.get(from, key);
			return typeof value === "function" ? value.bind(from) : value;
		},
	});
}
