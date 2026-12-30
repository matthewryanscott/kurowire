// Pictures of each state of the trial, in WebKit at a phone's size. The trial has to be given out already (`serve.ts`).
// `node .agents/phone/trial/pictures.ts <folder> <radius|alone> [width height] [which …]`

import { execFileSync } from "node:child_process";
import { mkdir, rename } from "node:fs/promises";
import { join } from "node:path";
import { type Page, webkit } from "playwright-core";
import { type Form, HEIGHTS, openTrial } from "./open.ts";

const [folder = "pictures", asked = "radius", wide = "390", high = "", ...which] = process.argv.slice(2);
const form = asked as Form;
const isAlone = form === "alone";
const size = { width: Number(wide), height: Number(high || HEIGHTS[form]) };
/** How much of the screen an iPhone's keyboard takes, with the line of words over it. */
const KEYBOARD = 336;
/** What lies below the page in a browser, and is covered first. */
const BARS = isAlone ? 0 : 83;
await mkdir(folder, { recursive: true });

const browser = await webkit.launch();
const HERE = "section:not([inert])";

interface Way {
	readonly query?: string;
	readonly scheme?: "dark" | "light";
	readonly size?: { readonly width: number; readonly height: number };
	readonly run?: (page: Page) => Promise<unknown>;
	/** With a keyboard. In a frame that isn't drawn by the page: the page gets lower, as Brave has it on an iPhone. */
	readonly keys?: true;
	/** Not for the form inside Radius's page. */
	readonly isAlone?: true;
}
const tap = (page: Page, card: string) => page.locator(`[data-card="${card}"]`).tap();
const rest = (page: Page, ms = 700) => page.waitForTimeout(ms);
const inside = async (page: Page, card: string) => {
	// Turned, a card may lie under the bar: then it is opened as a screen reader does.
	await tap(page, card).catch(() =>
		page.locator(`[data-card="${card}"]`).evaluate((element) => (element as HTMLElement).click()),
	);
	await rest(page);
};
const write = async (page: Page, words = "") => {
	await page.locator(`${HERE} [data-composer-field] [contenteditable]`).tap();
	await rest(page, 500);
	if (words !== "") {
		await page.keyboard.type(words);
	}
};
const name = (page: Page) => page.locator('header [data-place="0"]');
/** Two fingers, as the page hears them. */
const glide = (page: Page, how: "near" | "all") =>
	page.evaluate((way) => {
		const stage = (
			globalThis as unknown as {
				stage: {
					glide: (to: unknown, ms: number) => void;
					at: (id: string, z: number) => unknown;
					reading: number;
					all: unknown;
				};
			}
		).stage;
		stage.glide(way === "all" ? stage.all : stage.at("tomas", stage.reading), 1);
	}, how);
/** Card `id` in the hand, over card `over`, where one rests with it. */
const laid = async (page: Page, id: string, over: string) => {
	await page.evaluate(() => {
		const { stage } = globalThis as unknown as {
			stage: { glide: (to: unknown, ms: number) => void; at: (id: string, z: number) => unknown };
		};
		stage.glide(stage.at("decisions", 0.26), 1);
	});
	await rest(page, 500);
	await page.evaluate(
		([one, other]) => {
			const middle = (which: string) => {
				const box = document.querySelector(`[data-card="${which}"]`)?.getBoundingClientRect() ?? new DOMRect();
				return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
			};
			const [from, to] = [middle(one), middle(other)];
			const on = document.elementFromPoint(from.x, from.y);
			const say = (type: string, part: number) =>
				on?.dispatchEvent(
					new PointerEvent(type, {
						bubbles: true,
						pointerId: 7,
						pointerType: "touch",
						isPrimary: true,
						clientX: from.x + (to.x - from.x) * part + 8,
						clientY: from.y + (to.y - from.y) * part + 10,
					}),
				);
			say("pointerdown", 0);
			for (const [n, part] of [0.3, 0.6, 0.85, 1].entries()) {
				setTimeout(() => say("pointermove", part), 560 + n * 30);
			}
			Object.assign(globalThis, { letGo: () => say("pointerup", 1) });
		},
		[id, over] as const,
	);
	await rest(page, 1300);
};
const LONG =
	"And does it hold when the clocks change in March? That night has an hour less, and the boat at 02:40 is gone then. I'd rather have it say so than leave a gap.";

const WAYS: Readonly<Record<string, Way>> = {
	map: {},
	"map-near": { run: (page) => glide(page, "near") },
	"map-all": { run: (page) => glide(page, "all") },
	"map-low": {
		// So far out that the low ones have no room for a face.
		run: (page) =>
			page.evaluate(() => {
				const { stage } = globalThis as unknown as {
					stage: { glide: (to: unknown, ms: number) => void; at: (id: string, z: number) => unknown };
				};
				stage.glide(stage.at("tomas", 0.118), 1);
			}),
	},
	"map-held": {
		run: async (page) => {
			const box = await page.locator('[data-card="okoro"]').boundingBox();
			await page.evaluate(
				([x, y]) => {
					const on = document.elementFromPoint(x, y);
					const say = (type: string, at: number) =>
						on?.dispatchEvent(
							new PointerEvent(type, {
								bubbles: true,
								pointerId: 7,
								pointerType: "touch",
								isPrimary: true,
								clientX: x + at,
								clientY: y + at * 1.6,
							}),
						);
					say("pointerdown", 0);
					setTimeout(() => say("pointermove", -14), 600);
					setTimeout(() => say("pointermove", -38), 650);
				},
				[(box?.x ?? 0) + 50, (box?.y ?? 0) + 60] as const,
			);
			await rest(page, 900);
		},
	},
	"map-joins": { run: (page) => laid(page, "decisions", "roadmap") },
	"map-puts": { run: (page) => laid(page, "decisions", "research") },
	"map-grouped": {
		run: async (page) => {
			await laid(page, "decisions", "roadmap");
			await page.evaluate(() => (globalThis as unknown as { letGo: () => void }).letGo());
			await rest(page, 900);
		},
	},
	"map-menu": {
		run: async (page) => {
			const box = await page.locator('[data-card="okoro"]').boundingBox();
			await page.evaluate(
				([x, y]) => {
					const on = document.elementFromPoint(x, y);
					const say = (type: string) =>
						on?.dispatchEvent(
							new PointerEvent(type, {
								bubbles: true,
								pointerId: 7,
								pointerType: "touch",
								isPrimary: true,
								clientX: x,
								clientY: y,
							}),
						);
					say("pointerdown");
					setTimeout(() => say("pointerup"), 600);
				},
				[(box?.x ?? 0) + 50, (box?.y ?? 0) + 60] as const,
			);
			await rest(page, 1500);
		},
	},
	"map-pick": {
		run: async (page) => {
			await page.getByLabel("Everything else").tap();
			await rest(page);
			await page.getByRole("button", { name: /Pick several/u }).tap();
			await rest(page);
			await tap(page, "tomas");
			await tap(page, "okoro");
			await tap(page, "pia");
		},
	},
	// Each is caught where one understands it. The first comes 900 ms after the map is there, of which 500 are over by then.
	"hint-move": { query: "keyboard=0&first", run: (page) => rest(page, 750) },
	"hint-zoom": { query: "keyboard=0&first", run: (page) => rest(page, 2650) },
	"hint-swipe": {
		query: "keyboard=0&first",
		run: async (page) => {
			await tap(page, "tomas");
			await rest(page, 2050);
		},
	},
	"hint-hold": {
		query: "keyboard=0&first",
		run: async (page) => {
			await page.evaluate(() => {
				const on = document.elementFromPoint(300, innerHeight - 150);
				for (const [type, x] of [
					["pointerdown", 300],
					["pointermove", 285],
					["pointermove", 280],
					["pointerup", 280],
				] as const) {
					on?.dispatchEvent(
						new PointerEvent(type, {
							bubbles: true,
							pointerId: 5,
							pointerType: "touch",
							isPrimary: true,
							clientX: x,
							clientY: innerHeight - 150,
						}),
					);
				}
			});
			await inside(page, "tomas");
			await page.evaluate(() => history.back());
			await rest(page, 2050);
		},
	},
	inside: { run: (page) => inside(page, "tomas") },
	"inside-keys": {
		keys: true,
		run: async (page) => {
			await inside(page, "tomas");
			await write(page);
		},
	},
	"inside-long": {
		keys: true,
		run: async (page) => {
			await inside(page, "tomas");
			await write(page, LONG);
		},
	},
	"inside-reads": {
		keys: true,
		run: async (page) => {
			await inside(page, "tomas");
			await write(page, LONG);
			await page.locator(`${HERE} [data-talk]`).evaluate((talk) => (talk.scrollTop = -330));
		},
	},
	"inside-operator": { run: (page) => inside(page, "mira") },
	"inside-failed": { run: (page) => inside(page, "rafa") },
	swipe: {
		run: async (page) => {
			await inside(page, "tomas");
			await page.evaluate(() => {
				const pager = document.querySelector("section")?.parentElement?.parentElement as HTMLElement;
				pager.style.scrollSnapType = "none";
				const to = pager.scrollLeft + pager.clientWidth * 0.42;
				setInterval(() => {
					pager.scrollLeft = to;
					pager.dispatchEvent(new Event("scroll"));
				}, 40);
			});
		},
	},
	list: {
		run: async (page) => {
			await inside(page, "tomas");
			await name(page).tap();
			await rest(page);
		},
	},
	"list-find": {
		keys: true,
		run: async (page) => {
			await inside(page, "tomas");
			await name(page).tap();
			await rest(page);
			await page.getByLabel("Find by name or role").fill("test");
		},
	},
	sectors: {
		run: async (page) => {
			await page.getByRole("button", { name: "Core" }).first().tap();
			await rest(page);
		},
	},
	question: { run: (page) => inside(page, "lune") },
	"question-picked": {
		run: async (page) => {
			await inside(page, "lune");
			await page.locator(`${HERE} label`, { hasText: "Amber, with the minutes" }).tap();
		},
	},
	"question-own": {
		keys: true,
		run: async (page) => {
			await inside(page, "lune");
			await page.locator(`${HERE}`).getByRole("button", { name: "In your words" }).first().tap();
			await rest(page, 500);
			await page.keyboard.type("Amber, but only from five minutes on");
		},
	},
	"question-sent": {
		run: async (page) => {
			await page.getByRole("button", { name: /for you/u }).tap();
			await rest(page);
			await page.getByRole("button", { name: "All as suggested" }).tap();
			await page.getByRole("button", { name: "Send" }).tap();
			await rest(page, 900);
		},
	},
	"new-agent": {
		run: async (page) => {
			await page.getByLabel("Something new").tap();
			await rest(page);
		},
	},
	"new-agent-keys": {
		keys: true,
		run: async (page) => {
			await page.getByLabel("Something new").tap();
			await rest(page);
			await page.getByPlaceholder("It can wait, too").tap();
			await page.keyboard.type(
				"Look why the app starts slowly on old phones, and tell me before you change anything.",
			);
		},
	},
	"new-note": {
		run: async (page) => {
			await page.getByLabel("Something new").tap();
			await rest(page);
			await page.getByRole("button", { name: "Note", exact: true }).tap();
		},
	},
	"new-other": {
		run: async (page) => {
			await page.getByLabel("Something new").tap();
			await rest(page);
			await page.getByRole("button", { name: "Other", exact: true }).tap();
		},
	},
	more: {
		run: async (page) => {
			await page.getByLabel("Everything else").tap();
			await rest(page);
		},
	},
	running: {
		run: async (page) => {
			await page.getByLabel("Everything else").tap();
			await rest(page);
			await page.getByRole("button", { name: /running/u }).tap();
			await rest(page);
		},
	},
	"card-menu": {
		run: async (page) => {
			await inside(page, "tomas");
			await page.getByLabel("What one can do with Tomas").tap();
			await rest(page);
		},
	},
	plan: {
		run: async (page) => {
			await inside(page, "tomas");
			await page.locator(`${HERE} > button`).first().tap();
			await rest(page);
		},
	},
	file: {
		run: async (page) => {
			await inside(page, "tomas");
			await page.getByLabel("What one can do with Tomas").tap();
			await rest(page);
			await page.getByRole("button", { name: /Files it changed/u }).tap();
			await rest(page);
		},
	},
	merge: {
		run: async (page) => {
			await page.getByRole("button", { name: "Core" }).first().tap();
			await rest(page);
			await page.getByRole("button", { name: "Merge…" }).tap();
			await rest(page);
		},
	},
	...Object.fromEntries(
		(
			[
				["settings", ""],
				["settings-grid", "This grid"],
				["settings-look", "Look"],
				["settings-roles", "Roles"],
			] as const
		).map(([picture, part]): [string, Way] => [
			picture,
			{
				run: async (page) => {
					await page.getByLabel("Everything else").tap();
					await rest(page);
					await page.getByRole("button", { name: /Settings/u }).tap();
					await rest(page);
					if (part !== "") {
						await page.getByRole("button", { name: new RegExp(`^${part}`, "u") }).tap();
					}
				},
			},
		]),
	),
	note: {
		run: async (page) => {
			await glide(page, "all");
			await rest(page, 400);
			await inside(page, "roadmap");
		},
	},
	"note-writes": {
		keys: true,
		run: async (page) => {
			await glide(page, "all");
			await rest(page, 400);
			await inside(page, "roadmap");
			await page.locator(HERE).getByRole("button", { name: "Write" }).tap();
			await rest(page, 500);
		},
	},
	group: { run: (page) => inside(page, "research") },
	cell: { run: (page) => inside(page, "watch") },
	empty: { query: "sector=empty" },
	"empty-keys": {
		query: "sector=empty",
		keys: true,
		run: (page) => page.locator("[data-composer-field] [contenteditable]").tap(),
	},
	fleet: { query: "sector=fleet" },
	"fleet-all": { query: "sector=fleet&calls", run: (page) => glide(page, "all") },
	"light-map": { query: "theme=pi", scheme: "light" },
	"light-inside": { query: "theme=pi", scheme: "light", run: (page) => inside(page, "tomas") },
	"light-all": { query: "theme=pi&sector=fleet&calls", scheme: "light", run: (page) => glide(page, "all") },
	"dark-map": { query: "theme=pi", scheme: "dark" },
	"plan-inside": { query: "theme=flight-plan", scheme: "light", run: (page) => inside(page, "tomas") },
	"deep-map": { query: "theme=deep-field", scheme: "dark" },
	"side-map": { isAlone: true, size: { width: size.height, height: size.width } },
	"side-inside": { isAlone: true, size: { width: size.height, height: size.width }, run: (page) => inside(page, "tomas") },
	"side-keys": {
		isAlone: true,
		size: { width: size.height, height: size.width },
		query: "keyboard=209",
		run: async (page) => {
			await inside(page, "tomas");
			await write(page);
		},
	},
	"letters-map": { query: "letters=135" },
	"letters-inside": { query: "letters=135", run: (page) => inside(page, "tomas") },
	"letters-double": { query: "letters=200", run: (page) => inside(page, "tomas") },
};

/** A keyboard, as the trial draws one. */
const keyboard = join(folder, "keyboard.png");
async function drawKeyboard(): Promise<void> {
	const context = await browser.newContext({ viewport: { ...size, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
	const page = await openTrial(context, "alone", `keyboard=${KEYBOARD}`);
	await rest(page, 400);
	await inside(page, "tomas");
	await write(page);
	await page.screenshot({ path: keyboard, clip: { x: 0, y: 844 - KEYBOARD, width: size.width, height: KEYBOARD } });
	await context.close();
}
/** How high the line is that Brave lays over the page, right above the keyboard. */
const LINE = 15;
/** What the phone shows then: what is left of the page, Brave's line over its end, and the keyboard. */
async function withKeyboard(file: string): Promise<void> {
	const taken = 2 * (KEYBOARD - BARS);
	const [across, left] = [2 * size.width, 2 * size.height - taken];
	const made = `${file}.made.png`;
	execFileSync("magick", [
		...["(", file, "-fill", "#34373d", "-draw", `rectangle 0,${left - 2 * LINE} ${across},${left}`],
		...["-fill", "#c8ccd4", "-font", "Helvetica", "-pointsize", "22", "-gravity", "south"],
		...["-annotate", "+0+5", "radius.earendil.com", ")"],
		...["(", keyboard, "-gravity", "north", "-crop", `${across}x${taken}+0+0`, "+repage", ")"],
		"-append",
		made,
	]);
	await rename(made, file);
}

let failed = 0;
const wanted = Object.entries(WAYS).filter(
	([picture, { isAlone: only }]) => (which.length === 0 || which.includes(picture)) && (isAlone || !only),
);
/** In a page of its own the trial draws the keyboard by itself, but not under a sheet. */
const needsKeys = (picture: string, { keys }: Way) => keys !== undefined && (!isAlone || picture === "new-agent-keys");
if (wanted.some(([picture, way]) => needsKeys(picture, way))) {
	await drawKeyboard();
}
for (const [picture, way] of wanted) {
	const { query = "", scheme = "dark", size: its = size, run, keys } = way;
	const isShort = isAlone && picture === "new-agent-keys";
	const context = await browser.newContext({
		viewport: { width: its.width, height: its.height - (isShort ? KEYBOARD : 0) },
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		colorScheme: scheme,
	});
	context.on("weberror", (error) => {
		failed += 1;
		console.log(`${picture}: the page says ${error.error().message}`);
	});
	const file = join(folder, `${picture}.png`);
	const page = await openTrial(
		context,
		form,
		`${isAlone && !query.includes("keyboard") ? `keyboard=${KEYBOARD}&` : ""}${query}`,
	);
	page.setDefaultTimeout(6000);
	try {
		await rest(page, 500);
		await run?.(page);
	} catch (error) {
		failed += 1;
		console.log(`${picture}: ${error instanceof Error ? error.message.split("\n").slice(0, 2).join(" ") : error}`);
	}
	if (keys !== undefined && !isAlone) {
		await context.pages()[0]?.setViewportSize({ width: size.width, height: size.height - (KEYBOARD - BARS) });
		await rest(page, 600);
	}
	await rest(page, 450);
	await page.screenshot({ path: file, caret: "initial" });
	if (isShort) {
		execFileSync("magick", [file, keyboard, "-append", file]);
	} else if (keys !== undefined && !isAlone) {
		await withKeyboard(file);
	}
	console.log(picture);
	await context.close();
}
await browser.close();
process.exit(failed === 0 ? 0 : 1);
