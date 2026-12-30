// Goes the ways a person goes, and says which of them don't lead where they should. `node .agents/phone/trial/flows.ts`: in
// Chromium, under real touches. `… flows.ts webkit`: in the iPhone's own engine, where fingers can only tap; what the map does
// with more is told to it as events, and a swipe is the scroller's. The trial has to be given out already (`serve.ts`). A third word
// picks the ways that have it in their name.

import { chromium, type Page, webkit } from "playwright-core";

const isWebKit = process.argv[2] === "webkit";
/** Only the ways with these words in their name. */
const only = process.argv[3] ?? "";
const browser = isWebKit
	? await webkit.launch()
	: await chromium.launch({
			...(process.env.CHROMIUM_BIN === undefined ? {} : { executablePath: process.env.CHROMIUM_BIN }),
		});
let failed = 0;

interface Hand {
	readonly page: Page;
	readonly touch: (
		type: "touchStart" | "touchMove" | "touchEnd",
		...on: { x: number; y: number }[]
	) => Promise<unknown>;
	readonly swipe: (from: { x: number; y: number }, to: { x: number; y: number }, holds?: number) => Promise<void>;
	/** Who stands in the bar. */
	readonly name: () => Promise<string>;
	readonly wait: (ms?: number) => Promise<void>;
	readonly tap: (words: string | RegExp) => Promise<void>;
}
const HERE = "section:not([inert])";

interface Of {
	readonly at?: string;
	/** Fingers that do more than tap or move the map: only where there are real ones. */
	readonly needsFingers?: true;
	readonly still?: true;
}
/** Fingers as events, where the engine takes none from outside. */
const asEvents =
	(page: Page): Hand["touch"] =>
	(type, ...on) =>
		page.evaluate(
			([kind, points]) => {
				const held = ((
					globalThis as unknown as { held?: Map<number, { on: Element | null; x: number; y: number }> }
				).held ??= new Map());
				const say = (what: string, id: number, x: number, y: number) =>
					held.get(id)?.on?.dispatchEvent(
						new PointerEvent(what, {
							bubbles: true,
							cancelable: true,
							pointerId: id + 10,
							pointerType: "touch",
							isPrimary: id === 0,
							clientX: x,
							clientY: y,
						}),
					);
				if (kind === "touchEnd") {
					for (const [id, { x, y }] of held) {
						say("pointerup", id, x, y);
					}
					held.clear();
					return;
				}
				for (const [id, { x, y }] of points.entries()) {
					const known = held.get(id);
					held.set(id, { on: known?.on ?? document.elementFromPoint(x, y), x, y });
					say(known === undefined ? "pointerdown" : "pointermove", id, x, y);
				}
			},
			[type, on] as const,
		);
async function flow(
	name: string,
	run: (hand: Hand) => Promise<void>,
	{ at = "?quiet&keyboard=336", needsFingers, still }: Of = {},
): Promise<void> {
	if (!name.includes(only)) {
		return;
	}
	if (needsFingers && isWebKit) {
		console.log(`not tried here: ${name}`);
		return;
	}
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 1,
		isMobile: true,
		hasTouch: true,
		colorScheme: "dark",
		reducedMotion: still ? "reduce" : "no-preference",
	});
	const page = await context.newPage();
	page.setDefaultTimeout(4000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const cdp = isWebKit ? undefined : await context.newCDPSession(page);
	const touch: Hand["touch"] =
		cdp === undefined
			? asEvents(page)
			: (type, ...on) =>
					cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.map((point, id) => ({ ...point, id })) });
	const wait = (ms = 700) => page.waitForTimeout(ms);
	try {
		await page.goto(`http://localhost:4390/${at}`);
		await page.locator("[data-card], h1, iframe").first().waitFor();
		await wait(500);
		await run({
			page,
			touch,
			wait,
			name: () =>
				page.evaluate(
					() =>
						(
							document.querySelector('header [data-place="0"] strong') ??
							document.querySelector("header > button > span")
						)?.textContent ?? "",
				),
			swipe: async (from, to, holds = 0) => {
				const isPage = await page.evaluate(
					([x, y]) => document.elementFromPoint(x, y)?.closest("section") !== null,
					[from.x, from.y] as const,
				);
				if (isWebKit && isPage) {
					await page.evaluate((by) => {
						const pager = document.querySelector("section")?.parentElement?.parentElement;
						(document.activeElement as HTMLElement | null)?.blur();
						pager?.scrollBy({ left: Math.sign(by) * (pager.clientWidth + 14), behavior: "smooth" });
					}, from.x - to.x);
					await wait(1100);
					return;
				}
				await touch("touchStart", from);
				await wait(holds);
				for (let n = 1; n <= 14; n++) {
					await touch("touchMove", {
						x: from.x + ((to.x - from.x) * n) / 14,
						y: from.y + ((to.y - from.y) * n) / 14,
					});
					await wait(12);
				}
				await touch("touchEnd");
				await wait(800);
			},
			tap: async (words) => {
				await page.getByRole("button", { name: words }).first().tap();
				await wait();
			},
		});
		if (errors.length > 0) {
			throw new Error(`the page says ${errors[0]}`);
		}
		console.log(`goes   ${name}`);
	} catch (error) {
		failed += 1;
		console.log(
			`FAILS  ${name}: ${error instanceof Error ? error.message.split("\n").slice(0, 3).join(" ") : error}`,
		);
		await page.screenshot({ path: `/tmp/flow-${failed}.png` });
	}
	await context.close();
}
const is = (found: unknown, wanted: unknown, what: string) => {
	if (JSON.stringify(found) !== JSON.stringify(wanted)) {
		throw new Error(`${what}: ${JSON.stringify(found)}, not ${JSON.stringify(wanted)}`);
	}
};
const depth = (page: Page) => page.evaluate(() => (history.state as { depth: number }).depth);
const card = (page: Page, id: string) => page.locator(`[data-card="${id}"]`);

await flow("a tap steps in, the phone's back steps out", async ({ page, name, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	is(await name(), "Tomas", "inside");
	is(await depth(page), 1, "steps back");
	await page.goBack();
	await wait();
	is(await name(), "Core", "back on the map");
	is(await page.locator("section").count(), 0, "pages left");
});
await flow("a swipe goes next door, in the grid's order, and back", async ({ page, name, swipe, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await swipe({ x: 330, y: 480 }, { x: 60, y: 480 });
	is(await name(), "Okoro", "after one");
	await swipe({ x: 330, y: 480 }, { x: 60, y: 480 });
	is(await name(), "Lune", "after two");
	await swipe({ x: 80, y: 480 }, { x: 340, y: 480 });
	is(await name(), "Okoro", "one back");
	await page.getByLabel("Back to the map").tap();
	await wait();
	is(await name(), "Core", "on the map");
});
await flow(
	"code scrolls before the page does",
	async ({ page, name, swipe, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		const code = page.locator(`${HERE} pre`);
		const box = await code.boundingBox();
		const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
		await swipe({ x: 300, y }, { x: 200, y });
		is(await name(), "Tomas", "still there");
		is((await code.evaluate((pre) => pre.scrollLeft)) > 20, true, "the code went");
	},
	{ needsFingers: true },
);
await flow("one finger moves the map, two zoom it, two taps go near", async ({ page, touch, swipe, wait }) => {
	const at = () =>
		page.evaluate(() => ({
			...(globalThis as unknown as { stage: { camera: { x: number; y: number; z: number } } }).stage.camera,
		}));
	const before = await at();
	await swipe({ x: 200, y: 700 }, { x: 120, y: 640 });
	const moved = await at();
	is(
		[moved.x > before.x, moved.y > before.y, moved.z === before.z],
		[true, true, true],
		`moved from ${JSON.stringify(before)} to ${JSON.stringify(moved)}`,
	);
	await touch("touchStart", { x: 150, y: 400 }, { x: 240, y: 440 });
	for (let n = 1; n <= 12; n++) {
		await touch("touchMove", { x: 150 - n * 5, y: 400 - n * 3 }, { x: 240 + n * 5, y: 440 + n * 3 });
		await wait(12);
	}
	await touch("touchEnd");
	await wait();
	is((await at()).z > moved.z * 1.5, true, "nearer");
	await page.goto(page.url());
	await wait(900);
	await page.touchscreen.tap(195, 690);
	await wait(120);
	await page.touchscreen.tap(195, 690);
	await wait(900);
	const { z } = await at();
	is(z > 0.8 && z < 0.95, true, `reading size, ${z}`);
});
await flow("held, a card comes along; let go, it is there", async ({ page, swipe }) => {
	const box = await card(page, "okoro").boundingBox();
	const from = { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 60 };
	await swipe(from, { x: from.x - 40, y: from.y - 120 }, 520);
	const after = await card(page, "okoro").boundingBox();
	is((box?.y ?? 0) - (after?.y ?? 0) > 90, true, "moved up");
	is(await page.locator("[data-sheet]").count(), 0, "no menu");
});
await flow("held and let go where it was, it says what one can do", async ({ page, touch, wait, name }) => {
	const box = await card(page, "okoro").boundingBox();
	await touch("touchStart", { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 60 });
	await wait(600);
	await touch("touchEnd");
	await wait();
	is(await page.locator("[data-sheet]").count(), 1, "its menu");
	await page.goBack();
	await wait();
	is(await page.locator("[data-sheet]").count(), 0, "closed by the phone's back");
	is(await name(), "Core", "still the map");
});
await flow(
	"a sheet goes down by a swipe",
	async ({ page, swipe, tap }) => {
		await tap("Everything else");
		await swipe({ x: 195, y: 260 }, { x: 195, y: 780 });
		is(await page.locator("[data-sheet]").count(), 0, "gone");
		is(await depth(page), 0, "steps back");
	},
	{ needsFingers: true },
);
await flow(
	"two fingers that close on a page leave it",
	async ({ page, name, touch, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		await touch("touchStart", { x: 90, y: 300 }, { x: 300, y: 560 });
		for (let n = 1; n <= 12; n++) {
			await touch("touchMove", { x: 90 + n * 6, y: 300 + n * 7 }, { x: 300 - n * 6, y: 560 - n * 7 });
			await wait(12);
		}
		await touch("touchEnd");
		await wait();
		is(await name(), "Core", "on the map");
	},
	{ needsFingers: true },
);
await flow("from the list to somebody in another sector, and out", async ({ page, name, tap, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await page.locator('header [data-place="0"]').tap();
	await wait();
	await page.getByLabel("Find by name or role").fill("sol");
	await wait(200);
	await page.locator("[data-sheet]").getByRole("button", { name: /^Sol/u }).tap();
	await wait(1100);
	is(await name(), "Sol", "there");
	is(await depth(page), 1, "one step back");
	await page.goBack();
	await wait();
	is(await name(), "Night boats", "the map of that sector");
	await tap("Everything else");
	is(await page.locator("[data-sheet]").count(), 1, "the sheet");
});
await flow("one goes round among those who need one", async ({ page, name, tap, wait }) => {
	await tap(/3 for you/u);
	is(await name(), "Lune", "first who asks");
	await page.locator(`${HERE} label`, { hasText: "Only the new time" }).tap();
	await page.getByRole("button", { name: "Send 1 of 2" }).tap();
	await wait();
	await tap(/Next: Rafa/u);
	is(await name(), "Rafa", "then who failed");
	await tap(/Next: Pia/u);
	await wait(1300);
	is(await name(), "Pia", "then who is done");
	is(await page.getByRole("button", { name: /Next:/u }).count(), 0, "nobody left");
});
await flow("a new agent is made, and one is inside it", async ({ page, name, tap, wait }) => {
	await tap("Something new");
	await page.getByRole("radio", { name: "Reviewer" }).tap();
	await page.getByPlaceholder("It can wait, too").fill("Read what Tomas changed");
	await tap("Spawn agent");
	await wait(1200);
	is(await name(), "Reviewer", "inside");
	is(
		await page
			.locator(`${HERE} [data-talk]`)
			.innerText()
			.then((text) => text.includes("Read what Tomas changed")),
		true,
		"told",
	);
	await page.getByLabel("Back to the map").tap();
	await wait();
	is(await page.getByLabel(/^Reviewer, Reviewer/u).count(), 1, "on the map");
	is(await depth(page), 0, "steps back");
});
await flow(
	"writing: the box is over the keyboard, a swipe puts it away, the words stay",
	async ({ page, name, swipe, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		await page.locator(`${HERE} [data-composer-field] [contenteditable]`).tap();
		await wait(500);
		await page.keyboard.type("Half a thought");
		const box = await page.locator(`${HERE} [data-composer-field]`).boundingBox();
		const foot = (box?.y ?? 0) + (box?.height ?? 0);
		is(foot > 844 - 336 - 12 && foot <= 844 - 336, true, `the box ends at ${foot}`);
		await swipe({ x: 330, y: 300 }, { x: 60, y: 300 });
		is(await name(), "Okoro", "next door");
		is(await page.locator("[data-keyboard]").count(), 0, "the keyboard is down");
		await swipe({ x: 80, y: 480 }, { x: 340, y: 480 });
		is(
			(await page.locator(`${HERE} [data-composer-field] [contenteditable]`).innerText()).trim(),
			"Half a thought",
			"the words",
		);
	},
);
await flow("several are picked", async ({ page, tap }) => {
	await tap("Everything else");
	await tap(/Pick several/u);
	await card(page, "tomas").tap();
	await card(page, "pia").tap();
	await card(page, "okoro").tap();
	await card(page, "pia").tap();
	is(await page.getByText("2 picked").count(), 1, "how many");
	await tap("Stop picking");
	is(await page.getByRole("button", { name: /for you/u }).count(), 1, "the thumb's line");
});
await flow("a note is ticked and written in", async ({ page, name, wait }) => {
	await page.locator("header > button").nth(1).tap();
	await wait();
	await page.getByRole("button", { name: "In Core" }).tap();
	await page
		.locator("[data-sheet]")
		.getByRole("button", { name: /^Roadmap/u })
		.tap();
	await wait(1000);
	is(await name(), "Roadmap", "the note");
	await page.locator(`${HERE} label`, { hasText: "Late boats" }).tap();
	is(await page.locator(`${HERE} input:checked`).count(), 2, "ticked");
	await page.locator(HERE).getByRole("button", { name: "Write" }).tap();
	await wait(500);
	await page.keyboard.type("New: ");
	await page.locator(HERE).getByRole("button", { name: "Done" }).tap();
	await wait();
	is((await page.locator(`${HERE} [data-note]`).innerText()).includes("New:"), true, "written");
});
await flow("the head pulled down leaves", async ({ name, page, swipe, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await swipe({ x: 160, y: 26 }, { x: 160, y: 300 });
	is(await name(), "Core", "on the map");
});
await flow(
	"three hundred open and swipe like ten",
	async ({ page, name, swipe, wait }) => {
		await page.touchscreen.tap(60, 260);
		await wait();
		const first = await name();
		await swipe({ x: 330, y: 480 }, { x: 60, y: 480 });
		is((await name()) !== first, true, "another one");
		is((await page.locator("section").count()) <= 5, true, "pages there");
	},
	{ at: "?quiet&keyboard=336&sector=fleet" },
);
await flow(
	"with less motion it opens, goes on and leaves",
	async ({ page, name, wait }) => {
		await card(page, "tomas").tap();
		await wait(300);
		is(await name(), "Tomas", "inside");
		await page.getByLabel("Back to the map").tap();
		await wait(300);
		is(await page.locator("section").count(), 0, "left");
	},
	{ still: true },
);
await flow(
	"a keyboard that is expected and doesn't come isn't expected again",
	async ({ page, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		const field = page.locator(`${HERE} [data-composer-field] [contenteditable]`);
		await field.tap();
		await wait(500);
		is(await page.locator("[data-keyboard]").count(), 1, "expected");
		await wait(900);
		is(await page.locator("[data-keyboard]").count(), 0, "given up");
		const box = await page.locator(`${HERE} [data-composer-field]`).boundingBox();
		is((box?.y ?? 0) + (box?.height ?? 0) > 820, true, "the box is at the foot");
		await field.evaluate((element) => (element as HTMLElement).blur());
		await wait(200);
		await field.tap();
		await wait(400);
		is(await page.locator("[data-keyboard]").count(), 0, "expected again");
	},
	{ at: "?quiet" },
);
await flow(
	"a keyboard that is higher than expected: the box is over it all the same",
	async ({ page, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		await page.locator(`${HERE} [data-composer-field] [contenteditable]`).tap();
		await wait(280);
		// As the phone tells it: the page has that much less.
		await page.setViewportSize({ width: 390, height: 844 - 381 });
		await wait(500);
		const box = await page.locator(`${HERE} [data-composer-field]`).boundingBox();
		const foot = (box?.y ?? 0) + (box?.height ?? 0);
		is(foot > 463 - 12 && foot <= 463, true, `the box ends at ${foot}`);
		is(await page.evaluate(() => localStorage.getItem("phone.keyboard.390")), "381", "remembered");
		await page.setViewportSize({ width: 390, height: 844 });
		await wait(500);
		is(await page.locator("[data-keyboard]").count(), 0, "down");
	},
	{ at: "?quiet" },
);
await flow(
	"inside Radius's page the box is over the keyboard, though nobody tells of it",
	async ({ page, wait }) => {
		const inside = page.frameLocator("iframe");
		await inside.locator('[data-card="tomas"]').tap();
		await wait(1000);
		is(await inside.locator('header [data-place="0"] strong').innerText(), "Tomas", "its name, in a line of its own");
		const field = inside.locator(`${HERE} [data-composer-field]`);
		await field.locator("[contenteditable]").tap();
		await wait(1500);
		const box = await field.boundingBox();
		const foot = (box?.y ?? 0) + (box?.height ?? 0);
		is(foot > 844 - 336 - 12 && foot <= 844 - 336, true, `the box ends at ${foot}`);
		await page.evaluate(() => history.back());
		await wait(1000);
		is(await inside.locator("section").count(), 0, "left by the phone's back");
	},
	{ at: "framed.html" },
);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
