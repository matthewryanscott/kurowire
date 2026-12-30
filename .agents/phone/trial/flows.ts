// Goes the ways a person goes, and says which of them don't lead where they should.
// `node .agents/phone/trial/flows.ts [chromium|webkit] [radius|alone|told] [words in the name | part/parts, such as 1/3]`
//
// In Chromium under real touches. In WebKit, the iPhone's own engine, fingers can only tap: what the map does with more is
// told to it as events, and a swipe is the scroller's. The trial has to be given out already (`serve.ts`).

import { chromium, type Page, webkit } from "playwright-core";
import { type Form, HEIGHTS, openTrial } from "./open.ts";

const [engine = "chromium", asked = "radius", which = ""] = process.argv.slice(2);
/** All of them take longer than a short look may: `1/3` is every third, beginning with the first. */
const [part = 0, parts = 0] = /^\d+\/\d+$/u.test(which) ? which.split("/").map(Number) : [];
const only = parts > 0 ? "" : which;
let turn = 0;
const form = asked as Form;
const isWebKit = engine === "webkit";
const isAlone = form === "alone";
const HIGH = HEIGHTS[form];
/** How much a keyboard takes of a page of its own, and of one in a browser, whose bars it covers first. */
const KEYBOARD = isAlone ? 336 : 253;
const HERE = "section:not([inert])";
const FIELD = `${HERE} [data-composer-field]`;
const browser = isWebKit
	? await webkit.launch()
	: await chromium.launch({
			...(process.env.CHROMIUM_BIN === undefined ? {} : { executablePath: process.env.CHROMIUM_BIN }),
		});
let failed = 0;

interface Point {
	readonly x: number;
	readonly y: number;
}
interface Hand {
	readonly page: Page;
	readonly touch: (type: "touchStart" | "touchMove" | "touchEnd", ...on: Point[]) => Promise<unknown>;
	readonly swipe: (from: Point, to: Point, holds?: number) => Promise<void>;
	/** Who stands in the bar. */
	readonly name: () => Promise<string>;
	readonly wait: (ms?: number) => Promise<void>;
	readonly tap: (words: string | RegExp) => Promise<void>;
	/** The phone's own way back. */
	readonly back: () => Promise<void>;
	/** Where the box one writes in ends. */
	readonly foot: () => Promise<number>;
}
interface Of {
	readonly query?: string;
	/** Fingers that do more than tap or move the map: only where there are real ones. */
	readonly needsFingers?: true;
	readonly still?: true;
	/** Where it is to be tried; else everywhere. */
	readonly forms?: readonly Form[];
	readonly before?: (page: Page) => Promise<unknown>;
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
	{ query = "", needsFingers, still, forms, before }: Of = {},
): Promise<void> {
	if (!name.includes(only) || (forms !== undefined && !forms.includes(form))) {
		return;
	}
	turn += 1;
	if (parts > 0 && turn % parts !== part % parts) {
		return;
	}
	if (needsFingers && isWebKit) {
		console.log(`not tried here: ${name}`);
		return;
	}
	const context = await browser.newContext({
		viewport: { width: 390, height: HIGH },
		deviceScaleFactor: 1,
		isMobile: true,
		hasTouch: true,
		colorScheme: "dark",
		reducedMotion: still ? "reduce" : "no-preference",
	});
	const errors: string[] = [];
	context.on("weberror", (error) => errors.push(error.error().message));
	let page: Page | undefined;
	try {
		await before?.(context as unknown as Page);
		page = await openTrial(context, form, `${isAlone && !query.includes("keyboard") ? "keyboard=336&" : ""}${query}`);
		const at = page;
		at.setDefaultTimeout(4000);
		const cdp = isWebKit ? undefined : await context.newCDPSession(context.pages()[0] ?? at);
		const touch: Hand["touch"] =
			cdp === undefined
				? asEvents(at)
				: (type, ...on) =>
						cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.map((point, id) => ({ ...point, id })) });
		const wait = (ms = 700) => at.waitForTimeout(ms);
		await wait(500);
		await run({
			page: at,
			touch,
			wait,
			name: () =>
				at.evaluate(
					() =>
						(
							document.querySelector('header [data-place="0"] strong') ??
							document.querySelector("header button[data-hue] > span")
						)?.textContent ?? "",
				),
			back: async () => {
				await at.evaluate(() => history.back());
				await wait();
			},
			foot: async () => {
				const box = await at.locator(FIELD).boundingBox();
				return (box?.y ?? 0) + (box?.height ?? 0);
			},
			swipe: async (from, to, holds = 0) => {
				const isPage = await at.evaluate(
					(y) => document.querySelector("section [data-rides]") !== null && y > 60,
					from.y,
				);
				if (isWebKit && isPage) {
					await at.evaluate(() =>
						document.querySelector("section")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })),
					);
					await wait(200);
					await at.evaluate((by) => {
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
				await at.getByRole("button", { name: words }).first().tap();
				await wait();
			},
		});
		if (errors.length > 0) {
			throw new Error(`the page says ${errors[0]}`);
		}
		console.log(`goes   ${name}`);
	} catch (error) {
		failed += 1;
		console.log(`FAILS  ${name}: ${error instanceof Error ? error.message.split("\n").slice(0, 3).join(" ") : error}`);
		await page?.screenshot({ path: `/tmp/flow-${failed}.png` }).catch(() => undefined);
	}
	await context.close();
}
const is = (found: unknown, wanted: unknown, what: string) => {
	if (JSON.stringify(found) !== JSON.stringify(wanted)) {
		throw new Error(`${what}: ${JSON.stringify(found)}, not ${JSON.stringify(wanted)}`);
	}
};
const between = (found: number, from: number, to: number, what: string) => {
	if (!(found >= from && found <= to)) {
		throw new Error(`${what}: ${found}, not from ${from} to ${to}`);
	}
};
/**
 * How Brave on Ghost's iPhone told of its keyboard on 30 December 2026: how much of the page was left, of 735, one picture
 * after the other. `measured.ts` had it.
 */
const TOLD = [700, 663, 626, 594, 567, 545, 528, 515, 505, 498, 493, 489, 486, 484, 483, 481, 481, 480, 479];
/** What is left of the page here in the end, and how high the line is that Brave has over it there. */
const LEFT = HIGH - KEYBOARD;
const LINE = 15;
/** The keyboard comes as it does there, and the box is watched in each picture meanwhile. */
async function keyboardComes(page: Page): Promise<readonly number[]> {
	await page.evaluate((field) => {
		const feet: number[] = [];
		Object.assign(globalThis, { feet, watches: true });
		const step = () => {
			const box = document.querySelector(field)?.getBoundingClientRect();
			feet.push(Math.round(box?.bottom ?? 0));
			if ((globalThis as unknown as { watches: boolean }).watches) {
				requestAnimationFrame(step);
			}
		};
		step();
	}, FIELD);
	await page.waitForTimeout(100);
	for (const left of TOLD) {
		await page.setViewportSize({ width: 390, height: Math.round(HIGH - ((735 - left) / 256) * KEYBOARD) });
	}
	await page.waitForTimeout(700);
	return page.evaluate(() => {
		const all = globalThis as unknown as { feet: number[]; watches: boolean };
		all.watches = false;
		return all.feet;
	});
}
/** How much what stands on the keyboard keeps clear of it here: a line of the phone's small letters, and a little. */
const airOf = (page: Page) =>
	page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--air")));
/** A tap on a field. In WebKit one on a field in a sheet never ends for who drives it, though it does what it should. */
const write = (page: Page, what: string) =>
	isWebKit ? page.locator(what).evaluate((field) => (field as HTMLElement).focus()) : page.locator(what).tap();
const depth = (page: Page) => page.evaluate(() => (history.state as { depth?: number } | null)?.depth ?? 0);
const card = (page: Page, id: string) => page.locator(`[data-card="${id}"]`);

await flow("a tap steps in, the phone's back steps out", async ({ page, name, wait, back }) => {
	await card(page, "tomas").tap();
	await wait();
	is(await name(), "Tomas", "inside");
	is(await depth(page), 1, "steps back");
	await back();
	is(await name(), "Core", "back on the map");
	is(await page.locator("section").count(), 0, "pages left");
});
await flow("the name has its place in the bar, and none is in another's", async ({ page, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	const all = await page.evaluate(() =>
		[...document.querySelectorAll("header button")].map((each) => {
			const { left, right, width, height } = each.getBoundingClientRect();
			return { left, right, width, height };
		}),
	);
	for (const [n, one] of all.entries()) {
		between(one.width, 32, 400, `button ${n} is as wide as`);
		between(one.left, all[n - 1]?.right ?? 0, 390, `button ${n} begins at`);
	}
	is(await page.locator("header").count(), 1 + (await page.locator("[data-card] header").count()), "bars");
	is(await page.locator('header [data-place="0"] small').innerText(), "Running · Backend engineer", "how it does");
});
await flow("a swipe goes next door, in the grid's order, and back", async ({ page, name, swipe, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await swipe({ x: 330, y: 420 }, { x: 60, y: 420 });
	is(await name(), "Okoro", "after one");
	await swipe({ x: 330, y: 420 }, { x: 60, y: 420 });
	is(await name(), "Lune", "after two");
	await swipe({ x: 80, y: 420 }, { x: 340, y: 420 });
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
		await code.scrollIntoViewIfNeeded();
		await wait(300);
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
	await swipe({ x: 200, y: HIGH - 144 }, { x: 120, y: HIGH - 204 });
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
	await wait(1200);
	const bare = await page.evaluate((high) => {
		for (let y = high - 80; y > 60; y -= 10) {
			const on = document.elementFromPoint(195, y);
			if (on !== null && on.closest("[data-card], [data-solid], header") === null) {
				return y;
			}
		}
		return high - 100;
	}, HIGH);
	await page.touchscreen.tap(195, bare);
	await wait(120);
	await page.touchscreen.tap(195, bare);
	await wait(900);
	between((await at()).z, 0.8, 0.95, "reading size");
});
await flow("held, a card comes along; let go, it is there", async ({ page, swipe }) => {
	const box = await card(page, "tomas").boundingBox();
	const from = { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 60 };
	await swipe(from, { x: from.x - 40, y: from.y + 120 }, 520);
	const after = await card(page, "tomas").boundingBox();
	is((after?.y ?? 0) - (box?.y ?? 0) > 90, true, "moved down");
	is(await page.locator("[data-sheet]").count(), 0, "no menu");
});
await flow("held and let go where it was, it says what one can do", async ({ page, touch, wait, name, back }) => {
	const box = await card(page, "okoro").boundingBox();
	await touch("touchStart", { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 60 });
	await wait(600);
	await touch("touchEnd");
	await wait();
	is(await page.locator("[data-sheet]").count(), 1, "its menu");
	await back();
	is(await page.locator("[data-sheet]").count(), 0, "closed by the phone's back");
	is(await name(), "Core", "still the map");
});
/** The notes in sight, as from afar. */
const toNotes = async ({ page, wait }: Hand) => {
	await page.evaluate(() => {
		const { stage } = globalThis as unknown as {
			stage: { glide: (to: unknown, ms: number) => void; at: (id: string, z: number) => unknown };
		};
		stage.glide(stage.at("decisions", 0.26), 1);
	});
	await wait(400);
};
const middleOf = async (page: Page, id: string): Promise<Point> => {
	const box = await card(page, id).boundingBox();
	return { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 };
};
/** Lifts card `id` with a finger that is off its middle, and goes with it until its middle is on that of card `over`. */
const liftOnto = async ({ page, touch, wait }: Hand, id: string, over: string): Promise<Point> => {
	const [middle, to] = [await middleOf(page, id), await middleOf(page, over)];
	const from = { x: middle.x + 22, y: middle.y + 26 };
	await touch("touchStart", from);
	await wait(560);
	const by = { x: to.x - middle.x, y: to.y - middle.y };
	for (let n = 1; n <= 8; n += 1) {
		await touch("touchMove", { x: from.x + (by.x * n) / 8, y: from.y + (by.y * n) / 8 });
		await wait(16);
	}
	return { x: from.x + by.x, y: from.y + by.y };
};
const JOINS = "output[data-on]";
const groups = (page: Page) => page.locator('[data-card][data-kind="group"]').count();
await flow("a note laid on another makes one card of both, and Undo takes it back", async (hand) => {
	const { page, touch, wait, tap } = hand;
	await toNotes(hand);
	const before = await middleOf(page, "decisions");
	const finger = await liftOnto(hand, "decisions", "roadmap");
	is(await page.locator(JOINS).textContent(), "Group with Roadmap", "it says what comes of it");
	const words = await page.locator(JOINS).boundingBox();
	is((words?.y ?? 0) + (words?.height ?? 0) < finger.y - 40, true, "the words are clear of the finger");
	is(await card(page, "roadmap").getAttribute("data-joins"), "", "the lower one shows it");
	await touch("touchEnd");
	await wait(700);
	is(await groups(page), 2, "one more group");
	is(await card(page, "decisions").count(), 0, "no card of its own any more");
	is(await page.getByRole("button", { name: "Roadmap and more, a group of 2 notes" }).count(), 1, "both are in it");
	is(await page.locator("[data-joins], [data-lifted], [data-lifting], output[data-on]").count(), 0, "nothing is left of it");
	is(await page.locator("[data-sheet]").count(), 0, "no menu");
	await tap("Undo");
	await wait(300);
	is(await groups(page), 1, "taken back");
	const after = await middleOf(page, "decisions");
	between(Math.hypot(after.x - before.x, after.y - before.y), 0, 1, "where it was");
});
await flow("a note taken on from another stays by itself, and so does one beside another", async (hand) => {
	const { page, touch, wait } = hand;
	await toNotes(hand);
	const [one, other] = [await card(page, "decisions").boundingBox(), await card(page, "roadmap").boundingBox()];
	const at = await liftOnto(hand, "decisions", "roadmap");
	is(await page.locator(JOINS).count(), 1, "it says so at once");
	// To the left, until a little more and then a little less than 40 % of it lie on the other one.
	const [wide, high] = [one?.width ?? 0, one?.height ?? 0];
	const covers = (part: number) => (wide + (other?.width ?? 0)) / 2 - (part * wide * high) / Math.min(high, other?.height ?? 0);
	await touch("touchMove", { x: at.x - covers(0.46), y: at.y });
	await wait(60);
	is(await page.locator(JOINS).count(), 1, "46 %: still");
	await touch("touchMove", { x: at.x - covers(0.34), y: at.y });
	await wait(60);
	is(await page.locator(JOINS).count(), 0, "34 %: not any more");
	is(await page.locator("[data-joins], [data-joining]").count(), 0, "no ring either");
	await touch("touchEnd");
	await wait(400);
	is(await groups(page), 1, "no new group");
	is(await card(page, "decisions").count(), 1, "it is a card still");
});
await flow("a group takes a note, and a cell an agent", async (hand) => {
	const { page, touch, wait } = hand;
	await toNotes(hand);
	await liftOnto(hand, "decisions", "research");
	is(await page.locator(JOINS).textContent(), "Put into Research", "it says so");
	await touch("touchEnd");
	await wait(700);
	is(await page.getByRole("button", { name: "Research, a group of 4 notes" }).count(), 1, "it is in it");
	await page.evaluate(() => {
		const { stage } = globalThis as unknown as {
			stage: { glide: (to: unknown, ms: number) => void; at: (id: string, z: number) => unknown };
		};
		stage.glide(stage.at("watch", 0.26), 1);
	});
	await wait(400);
	const many = async () => (await card(page, "watch").getAttribute("aria-label")) ?? "";
	const before = await many();
	await liftOnto(hand, "rafa", "watch");
	is(await page.locator(JOINS).textContent(), "Join Harbour watch", "it says so");
	await touch("touchEnd");
	await wait(700);
	is((await many()) === before, false, "one more in it");
	is(await card(page, "rafa").count(), 0, "seen as that cell");
});
await flow("near the edge the map goes along with what one holds", async (hand) => {
	const { page, touch, wait } = hand;
	const x = () => page.evaluate(() => (globalThis as unknown as { stage: { camera: { x: number } } }).stage.camera.x);
	const from = await middleOf(page, "okoro");
	const before = await x();
	await touch("touchStart", from);
	await wait(560);
	await touch("touchMove", { x: from.x + 12, y: from.y + 10 });
	await wait(200);
	is(await x(), before, "in the middle it stays");
	for (const to of [360, 372, 384]) {
		await touch("touchMove", { x: to, y: from.y + 10 });
		await wait(30);
	}
	await wait(700);
	is((await x()) - before > 300, true, "it goes to the right");
	const held = await middleOf(page, "okoro");
	between(held.x, 380, 388, "the card is under the finger");
	await touch("touchMove", { x: 200, y: from.y + 10 });
	await wait(60);
	const there = await x();
	await wait(300);
	is(await x(), there, "away from the edge it stops");
	await touch("touchEnd");
	await wait(400);
	is(await card(page, "okoro").count(), 1, "and there it is");
});
await flow(
	"a sheet goes down by a swipe",
	async ({ page, swipe, tap }) => {
		await tap("Everything else");
		await swipe({ x: 195, y: 260 }, { x: 195, y: HIGH - 40 });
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
await flow("from the list to somebody in another sector, and out", async ({ page, name, tap, wait, back }) => {
	await card(page, "tomas").tap();
	await wait();
	await page.locator('header [data-place="0"]').tap();
	await wait();
	const here = page.locator('[data-sheet] [aria-current="true"]');
	is(await here.evaluate((row) => [getComputedStyle(row).boxShadow, getComputedStyle(row).borderInlineStartWidth]), ["none", "0px"], "a line at the edge of the one that is open");
	await page.getByLabel("Find by name or role").fill("sol");
	await wait(200);
	await page
		.locator("[data-sheet]")
		.getByRole("button", { name: /^Sol/u })
		.tap();
	await wait(1100);
	is(await name(), "Sol", "there");
	is(await depth(page), 1, "one step back");
	await back();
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
	is((await page.locator(`${HERE} [data-talk]`).innerText()).includes("Read what Tomas changed"), true, "told");
	await page.getByLabel("Back to the map").tap();
	await wait();
	is(await page.getByLabel(/^Reviewer, Reviewer/u).count(), 1, "on the map");
	is(await depth(page), 0, "steps back");
});
await flow("one writes, a swipe puts the keyboard away, the words stay", async ({ page, name, swipe, wait, foot }) => {
	await card(page, "tomas").tap();
	await wait();
	await page.locator(`${FIELD} [contenteditable]`).tap();
	await wait(500);
	is(await page.evaluate(() => document.activeElement?.matches("[contenteditable]")), true, "one can write");
	await page.keyboard.type("Half a thought");
	// In a frame it stays where it is: there the phone itself moves the whole page up.
	const end = isAlone ? HIGH - KEYBOARD - (await airOf(page)) : HIGH - 10;
	between(await foot(), end - 2, end + 2, "the box ends at");
	await swipe({ x: 330, y: 300 }, { x: 60, y: 300 });
	is(await name(), "Okoro", "next door");
	is(await page.locator("[data-keyboard]").count(), 0, "the keyboard is down");
	is(await page.evaluate(() => document.activeElement?.matches("[contenteditable]")), false, "one still writes");
	await swipe({ x: 80, y: 420 }, { x: 340, y: 420 });
	is((await page.locator(`${FIELD} [contenteditable]`).innerText()).trim(), "Half a thought", "the words");
});
await flow("one reads back while one writes", async ({ page, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await page.locator(`${FIELD} [contenteditable]`).tap();
	await wait(500);
	const talk = page.locator(`${HERE} [data-talk]`);
	await talk.evaluate((view) => (view.scrollTop = -250));
	await wait(200);
	is(await page.getByLabel("To the end").count(), 1, "the way to the end");
	await page.keyboard.type("Still here");
	is(await talk.evaluate((view) => view.scrollTop), -250, "it stays where one reads");
});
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
await flow("a note is ticked and written in, and its button is never covered", async ({ page, name, wait }) => {
	await page.locator("header button[data-hue]").tap();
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
	const done = page.locator(HERE).getByRole("button", { name: "Done" });
	const box = await done.boundingBox();
	between((box?.y ?? 0) + (box?.height ?? 0), 100, HIGH - KEYBOARD, "Done ends at");
	await done.tap();
	await wait();
	is((await page.locator(`${HERE} [data-note]`).innerText()).includes("New:"), true, "written");
	between(await page.locator(`${HERE} [data-note]`).evaluate((view) => view.clientHeight), HIGH - 60, HIGH, "all of the page again");
});
await flow("an answer in one's own words: field and button are over the keyboard", async ({ page, wait }) => {
	await card(page, "lune").tap();
	await wait();
	await page.locator(`${HERE} button`, { hasText: "In your words" }).first().tap();
	await wait(700);
	await page.keyboard.type("Amber, but only from five minutes on");
	const end = async (what: string) => {
		const box = await page.locator(what).boundingBox();
		return (box?.y ?? 0) + (box?.height ?? 0);
	};
	const field = `${HERE} textarea[aria-label^="In your words"]`;
	between(await end(field), 100, HIGH - KEYBOARD, "the field ends at");
	is(
		await page.locator(field).evaluate((element) => {
			const { left, top, width, height } = element.getBoundingClientRect();
			const seen = [0.15, 0.5, 0.85].map((part) => document.elementFromPoint(left + width / 2, top + height * part));
			return seen.map((each) => each === element);
		}),
		[true, true, true],
		"all of the field is seen",
	);
	between(await end(`${HERE} button:has-text("Send 1 of 2")`), 100, HIGH - KEYBOARD, "Send ends at");
});
await flow("the head pulled down leaves", async ({ name, page, swipe, wait }) => {
	await card(page, "tomas").tap();
	await wait();
	await swipe({ x: 200, y: 24 }, { x: 200, y: 300 });
	is(await name(), "Core", "on the map");
});
await flow(
	"from afar all three hundred are there, and a tap goes near before it opens",
	async ({ page, name, tap, wait }) => {
		await tap("Everything else");
		await tap("All of it");
		await wait(900);
		const seen = await page.evaluate(
			() =>
				[...document.querySelectorAll("[data-card]")].filter((each) => {
					const { left, right, top, bottom } = each.getBoundingClientRect();
					return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight;
				}).length,
		);
		is(seen, 300, "cards on the screen");
		is(await page.locator("[data-card] *").count(), 0, "what is in them");
		await page.touchscreen.tap(200, 300);
		await wait(900);
		is(await name(), "Fleet of 300", "still the map");
		const on = await page.evaluate(() => {
			const near = [200, 300, 400].map((y) => document.elementFromPoint(195, y)?.closest<HTMLElement>("[data-card]"));
			const one = near.find((each) => each);
			return { id: one?.dataset.card ?? "", wide: one?.getBoundingClientRect().width ?? 0 };
		});
		between(on.wide, 90, 130, "three beside each other, each as wide as");
		await card(page, on.id).tap();
		await wait();
		is(await page.locator("section").count() > 0, true, "inside");
	},
	{ query: "sector=fleet" },
);
await flow(
	"three hundred open and swipe like ten",
	async ({ page, name, swipe, wait }) => {
		const seen = await page.evaluate(() => {
			const on = [150, 250, 350].map((y) => document.elementFromPoint(195, y)?.closest<HTMLElement>("[data-card]"));
			return on.find((each) => each)?.dataset.card ?? "";
		});
		await card(page, seen).tap();
		await wait();
		const first = await name();
		await swipe({ x: 330, y: 420 }, { x: 60, y: 420 });
		is((await name()) !== first, true, "another one");
		is((await page.locator("section").count()) <= 5, true, "pages there");
	},
	{ query: "sector=fleet" },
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
	async ({ page, wait, foot }) => {
		await page.evaluate(() => localStorage.setItem(`phone.keyboard.alone.${innerWidth}`, "336"));
		await card(page, "tomas").tap();
		await wait();
		const field = page.locator(`${FIELD} [contenteditable]`);
		await field.tap();
		await wait(500);
		is(await page.locator("[data-keyboard]").count(), 1, "expected");
		await wait(900);
		is(await page.locator("[data-keyboard]").count(), 0, "given up");
		between(await foot(), HIGH - 12, HIGH, "the box ends at");
		await field.evaluate((element) => (element as HTMLElement).blur());
		await wait(200);
		await field.tap();
		await wait(400);
		is(await page.locator("[data-keyboard]").count(), 0, "expected again");
	},
	{ query: "keyboard=0", forms: ["alone"] },
);
await flow(
	"a keyboard that is told of late or higher than expected: the box is over it",
	async ({ page, name, wait, foot }) => {
		await card(page, "tomas").tap();
		await wait();
		const field = page.locator(`${FIELD} [contenteditable]`);
		await field.tap();
		await wait(280);
		// As the phone tells it: the page has that much less.
		const left = HIGH - KEYBOARD - 45;
		const end = left - (await airOf(page));
		await page.setViewportSize({ width: 390, height: left });
		await wait(600);
		between(await foot(), end - 2, end + 2, "the box ends at");
		is(await name(), "Tomas", "its name");
		between((await page.locator('header [data-place="0"]').boundingBox())?.y ?? -1, 0, 10, "which stands at");
		await page.setViewportSize({ width: 390, height: HIGH });
		await wait(600);
		is(await page.locator("[data-keyboard]").count(), 0, "down");
		await field.evaluate((element) => (element as HTMLElement).blur());
		await wait(900);
		// Seen once, it is expected: the box is there before the phone says a word.
		await field.tap();
		await wait(320);
		between(await foot(), end - 2, end + 2, "the second time the box ends at");
	},
	{ query: "keyboard=0", forms: ["alone", "told"] },
);
await flow(
	"a phone that moves the page by itself is left to it, and what it moves too far is put back",
	async ({ page, name, wait, foot }) => {
		// As Safari does it (27.3): the page is as low as it has to be at once, and a moment later it is scrolled all the same.
		await page.evaluate(() => {
			for (const each of [document.documentElement, document.body]) {
				each.style.cssText += "; overflow: visible; height: auto; position: static";
			}
			document.body.append(Object.assign(document.createElement("div"), { style: "height: 3000px" }));
			Object.assign(globalThis, { moved: 0 });
			addEventListener("scroll", () => Object.assign(globalThis, { moved: Math.max((globalThis as unknown as { moved: number }).moved, scrollY) }), { capture: true });
		});
		await card(page, "tomas").tap();
		await wait();
		const field = page.locator(`${FIELD} [contenteditable]`);
		const end = HIGH - KEYBOARD - (await airOf(page));
		for (const time of ["first", "second"]) {
			await field.tap();
			await wait(140);
			between(await foot(), HIGH - 12, HIGH - 8, `the ${time} time nothing moves before the phone does: the box ends at`);
			await page.setViewportSize({ width: 390, height: HIGH - KEYBOARD });
			await wait(100);
			await page.evaluate(() => scrollTo(0, 98));
			await wait(300);
			is(await page.evaluate(() => scrollY), 0, "it is put back");
			is(await page.evaluate(() => (globalThis as unknown as { moved: number }).moved > 0), true, "it was moved");
			between(await foot(), end - 2, end + 2, `the ${time} time the box ends at`);
			between((await page.locator('header [data-place="0"]').boundingBox())?.y ?? -1, 0, 10, `${await name()} stands at`);
			await field.evaluate((element) => (element as HTMLElement).blur());
			await page.setViewportSize({ width: 390, height: HIGH });
			await wait(900);
			between(await foot(), HIGH - 12, HIGH - 8, "down again the box ends at");
		}
		is(await page.evaluate(() => localStorage.getItem(`phone.keyboard.alone.${innerWidth}`)), "-1", "that is kept");
	},
	{ query: "keyboard=0", forms: ["alone"] },
);
await flow(
	"a keyboard told of in twenty steps: the box is clear of it and of the browser's line, and never dips behind it",
	async ({ page, name, wait }) => {
		await card(page, "tomas").tap();
		await wait();
		const field = page.locator(`${FIELD} [contenteditable]`);
		for (const time of ["first", "second", "third"]) {
			await field.tap();
			const feet = await keyboardComes(page);
			const [least, last] = [Math.min(...feet), feet.at(-1) ?? 0];
			between(last, LEFT - (await airOf(page)) - 2, LEFT - LINE - 4, `the ${time} time the box ends at`);
			// Once it has begun to rise it only rises.
			const back = Math.max(...feet.map((foot, n) => foot - Math.min(...feet.slice(0, n + 1))));
			between(back, 0, 3, `the ${time} time (${[...new Set(feet)].join(" ")}) it goes back by`);
			between(last - least, 0, 3, `the ${time} time it overshoots by`);
			is(await name(), "Tomas", "its name");
			between((await page.locator('header [data-place="0"]').boundingBox())?.y ?? -1, 0, 10, "which stands at");
			await field.evaluate((element) => (element as HTMLElement).blur());
			await page.setViewportSize({ width: 390, height: HIGH });
			await wait(1000);
			is(await page.locator("[data-keyboard]").count(), 0, "a keyboard is up");
		}
	},
	{ query: "keyboard=0", forms: ["radius", "told"] },
);
await flow(
	"after Send the keyboard goes down, and the answer has the screen",
	async ({ page, wait, foot }) => {
		await card(page, "tomas").tap();
		await wait();
		for (const words of ["And in March?", "And in October?"]) {
			await page.locator(`${FIELD} [contenteditable]`).tap();
			await keyboardComes(page);
			await page.keyboard.type(words);
			await page.locator(`${FIELD} button[type="submit"]`).tap();
			await wait(100);
			is(await page.evaluate(() => document.activeElement?.closest("[data-composer-field]") ?? null), null, "nobody writes");
			await page.setViewportSize({ width: 390, height: HIGH });
			await wait(600);
			is(await page.locator("[data-keyboard]").count(), 0, "it is down");
			between(await foot(), HIGH - 12, HIGH - 8, "the box ends at");
			is(await page.locator(HERE).getByText(words, { exact: true }).count(), 1, "said");
		}
	},
	{ query: "keyboard=0", forms: ["radius", "told"] },
);
await flow(
	"a page that gets lower while nobody writes has no keyboard",
	async ({ page, wait, foot }) => {
		// As a tab that was loaded behind another one, and is shown now.
		await page.setViewportSize({ width: 390, height: HIGH + 221 });
		await wait(400);
		await page.setViewportSize({ width: 390, height: HIGH });
		await wait(500);
		is(await page.locator("[data-keyboard]").count(), 0, "a keyboard is up");
		await card(page, "tomas").tap();
		await wait();
		between(await foot(), HIGH - 12, HIGH - 8, "the box ends at");
		is(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("phone.keyboard"))), [], "kept");
		await page.locator(`${FIELD} [contenteditable]`).tap();
		await keyboardComes(page);
		between(await foot(), LEFT - (await airOf(page)) - 2, LEFT - LINE - 4, "with a real one the box ends at");
	},
	{ query: "keyboard=0", forms: ["radius", "told"] },
);
await flow(
	"the same under a sheet, in a note and in an answer: field and button are clear of it",
	async ({ page, tap, wait, back }) => {
		const clear = async (what: string, of: string) => {
			const box = await page.locator(what).first().boundingBox();
			between((box?.y ?? 0) + (box?.height ?? 0), 60, LEFT - LINE - 4, `${of} ends at`);
			const isSeen = await page
				.locator(what)
				.first()
				.evaluate((element) => {
					const { left, top, width, height } = element.getBoundingClientRect();
					const on = document.elementFromPoint(left + width / 2, top + height / 2);
					return on !== null && (element === on || element.contains(on));
				});
			is(isSeen, true, `${of} is seen`);
		};
		await tap("Something new");
		await write(page, '[data-sheet] textarea[placeholder="It can wait, too"]');
		await keyboardComes(page);
		await page.keyboard.type("Look why it starts slowly");
		await clear('[data-sheet] textarea[placeholder="It can wait, too"]', "the field of a new agent");
		await clear('[data-sheet] button:has-text("Spawn agent")', "its button");
		await page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await page.setViewportSize({ width: 390, height: HIGH });
		await wait(900);
		await back();
		await card(page, "lune").tap();
		await wait();
		await page.locator(`${HERE} button`, { hasText: "In your words" }).first().tap();
		await keyboardComes(page);
		await page.keyboard.type("Amber, but only from five minutes on");
		await clear(`${HERE} textarea[aria-label^="In your words"]`, "an answer's field");
		await clear(`${HERE} button:has-text("Send 1 of 2")`, "Send");
		await page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await page.setViewportSize({ width: 390, height: HIGH });
		await wait(900);
		await page.locator('header [data-place="0"]').tap();
		await wait();
		await page
			.locator("[data-sheet]")
			.getByRole("button", { name: /^Roadmap/u })
			.tap();
		await wait(1000);
		await page.locator(HERE).getByRole("button", { name: "Write" }).tap();
		await keyboardComes(page);
		await clear(`${HERE} button:has-text("Done")`, "a note's Done");
	},
	{ query: "keyboard=0", forms: ["radius", "told"] },
);
await flow(
	"one minute: the box goes up with each Not yet, and stays there",
	async ({ page, wait, foot, tap }) => {
		await wait(1600);
		await page.locator(`${FIELD} [contenteditable]`).tap();
		await keyboardComes(page);
		await wait(900);
		const before = await foot();
		await tap("Not yet");
		await tap("Not yet");
		const after = await foot();
		is(before - after, 12, "higher by");
		is(await page.evaluate(() => document.activeElement?.matches("[contenteditable]")), true, "one still writes");
		await tap(/^Yes$/u);
		await tap(/^No$/u);
		await tap(/^Close$/u);
		is(await page.getByRole("button", { name: "Close" }).count(), 0, "it is gone");
		is(await page.evaluate(() => localStorage.getItem("phone.air")), "12", "kept");
	},
	{ query: "keyboard=0&check", forms: ["radius"] },
);
const shown = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>("[data-hint]")?.dataset.hint ?? "none");
const camera = (page: Page) =>
	page.evaluate(() => {
		const { x, y, z } = (globalThis as unknown as { stage: { camera: { x: number; y: number; z: number } } }).stage.camera;
		return [x, y, z].map((value) => Math.round(value * 100) / 100);
	});
await flow(
	"the first time: the map shows how it is moved, a touch ends it and goes through, and it never comes back",
	async ({ page, name, wait, back }) => {
		const before = await camera(page);
		await wait(900);
		is(await shown(page), "move", "after a moment");
		is((await page.locator("[data-hint] output").innerText()).includes("One finger moves, two zoom"), true, "it is said, too");
		await wait(700);
		const moved = await camera(page);
		is(moved[0] !== before[0] && moved[1] !== before[1], true, "the map goes along");
		const box = await card(page, "pia").boundingBox();
		await page.touchscreen.tap((box?.x ?? 0) + 40, (box?.y ?? 0) + 30);
		await wait(250);
		is(await shown(page), "none", "touched, it is gone");
		await wait(600);
		is(await name(), "Pia", "and the card it was meant for is open");
		await back();
		await wait(500);
		// Not seen to its end and not done: it comes once more, and all of it this time.
		await wait(1000);
		is(await shown(page), "move", "once more");
		await wait(9400);
		is(await shown(page), "none", "played to its end");
		is(await page.evaluate(() => localStorage.getItem("phone.hints")), '["move"]', "kept on the device");
	},
	{ query: "keyboard=0&first" },
);
await flow(
	"inside it shows who is next, and a swipe is the end of it",
	async ({ page, name, wait, swipe, back }) => {
		await swipe({ x: 200, y: HIGH - 144 }, { x: 150, y: HIGH - 170 });
		is(await page.evaluate(() => localStorage.getItem("phone.hints")), '["move"]', "who moves the map needs no hint for it");
		await card(page, "tomas").tap();
		await wait(2100);
		is(await shown(page), "swipe", "inside");
		is((await page.locator("[data-hint] output").innerText()).includes("Swipe: Okoro is next"), true, "it says who");
		await wait(350);
		const at = await page
			.locator('section[aria-label="Tomas"]')
			.evaluate((section) => section.getBoundingClientRect().left);
		between(at, -130, -20, "the page has gone aside by");
		await swipe({ x: 330, y: 420 }, { x: 60, y: 420 });
		is(await name(), "Okoro", "next door");
		await wait(2600);
		is(await shown(page), "none", "it doesn't come again");
		is(
			Math.round(await page.locator('section[aria-label="Okoro"]').evaluate((all) => all.getBoundingClientRect().left)),
			0,
			"the page is in its place",
		);
		await back();
		await wait(1300);
		is(await shown(page), "hold", "back on the map: a card is held");
		await wait(900);
		is(await page.locator("[data-lifted]").count(), 1, "it comes off the ground");
		await wait(6500);
		is(await shown(page), "none", "over");
		is(await page.locator("[data-lifted]").count(), 0, "and it is put back");
		await page.goto(page.url().replace("first", "quiet"));
		await wait(2500);
		is(await shown(page), "none", "never again");
	},
	{ query: "keyboard=0&first" },
);
await flow(
	"a hint one interrupts doesn't come again before one is back",
	async ({ page, wait, name, back }) => {
		await wait(1300);
		is(await shown(page), "move", "it comes");
		await page.touchscreen.tap(30, HIGH - 120);
		await wait(2200);
		is(await shown(page), "none", "it leaves one alone");
		await card(page, "tomas").tap();
		await wait(900);
		is(await name(), "Tomas", "inside");
		await back();
		await wait(1500);
		is(await shown(page), "move", "back again, it is there");
	},
	{ query: "keyboard=0&first" },
);
await flow(
	"with less motion a hint stands still, and is read out",
	async ({ page, wait }) => {
		const before = await camera(page);
		await wait(1500);
		is(await shown(page), "move", "it comes");
		is(await camera(page), before, "nothing moves");
		is((await page.locator("[data-hint] output").textContent())?.includes("Each card is a button, too"), true, "more for a screen reader");
		await wait(5200);
		is(await shown(page), "none", "it goes");
	},
	{ query: "keyboard=0&first", still: true },
);
await flow(
	"where nobody may be framed, it is there all the same",
	async ({ page, name, wait, back }) => {
		await card(page, "tomas").tap();
		await wait();
		is(await name(), "Tomas", "inside");
		await back();
		is(await name(), "Core", "back on the map");
	},
	{
		forms: ["radius"],
		before: (context) =>
			context.route("**/trial.html*", async (route) => {
				const response = await route.fetch();
				await route.fulfill({
					response,
					headers: { ...response.headers(), "content-security-policy": "frame-ancestors https://radius.earendil.com" },
				});
			}),
	},
);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
