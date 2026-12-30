// Pictures of each state of the trial, in WebKit at a phone's size. The trial has to be given out already (`serve.ts`).
// `node .agents/phone/trial/pictures.ts <folder> [width height] [which …]`

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Page, webkit } from "playwright-core";

const [folder = "pictures", wide = "390", high = "844", ...which] = process.argv.slice(2);
const size = { width: Number(wide), height: Number(high) };
/** How much of the screen an iPhone's keyboard takes, with the line of words over it. */
const KEYBOARD = 336;
await mkdir(folder, { recursive: true });

const browser = await webkit.launch();
const HERE = "section:not([inert])";

interface Way {
	readonly query?: string;
	readonly scheme?: "dark" | "light";
	readonly size?: { readonly width: number; readonly height: number };
	readonly run?: (page: Page) => Promise<unknown>;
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
const name = (page: Page) => page.locator("header > button").nth(2);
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
const LONG =
	"And does it hold when the clocks change in March? That night has an hour less, and the boat at 02:40 is gone then. I'd rather have it say so than leave a gap.";

const WAYS: Readonly<Record<string, Way>> = {
	map: {},
	"map-near": { run: (page) => glide(page, "near") },
	"map-all": { run: (page) => glide(page, "all") },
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
	inside: { run: (page) => inside(page, "tomas") },
	"inside-keys": {
		run: async (page) => {
			await inside(page, "tomas");
			await write(page);
		},
	},
	"inside-long": {
		run: async (page) => {
			await inside(page, "tomas");
			await write(page, LONG);
		},
	},
	"inside-reads": {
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
	"shared-map": { query: "shared" },
	"shared-inside": { query: "shared", run: (page) => inside(page, "tomas") },
	"shared-keys": {
		query: "shared",
		run: async (page) => {
			await inside(page, "tomas");
			await write(page);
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
		size: { width: size.width, height: size.height - KEYBOARD },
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
		run: (page) => page.locator("[data-composer-field] [contenteditable]").tap(),
	},
	fleet: { query: "sector=fleet" },
	"fleet-all": { query: "sector=fleet", run: (page) => glide(page, "all") },
	"light-map": { query: "theme=pi", scheme: "light" },
	"light-inside": { query: "theme=pi", scheme: "light", run: (page) => inside(page, "tomas") },
	"dark-map": { query: "theme=pi", scheme: "dark" },
	"plan-inside": { query: "theme=flight-plan", scheme: "light", run: (page) => inside(page, "tomas") },
	"deep-map": { query: "theme=deep-field", scheme: "dark" },
	"side-map": { size: { width: size.height, height: size.width } },
	"side-inside": { size: { width: size.height, height: size.width }, run: (page) => inside(page, "tomas") },
	"side-keys": {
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

let failed = 0;
for (const [picture, { query = "", scheme = "dark", size: its = size, run }] of Object.entries(WAYS)) {
	if (which.length > 0 && !which.includes(picture)) {
		continue;
	}
	const context = await browser.newContext({
		viewport: { ...its },
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		colorScheme: scheme,
	});
	const page = await context.newPage();
	page.setDefaultTimeout(6000);
	page.on("pageerror", (error) => {
		failed += 1;
		console.log(`${picture}: the page says ${error.message}`);
	});
	try {
		await page.goto(
			`http://localhost:4390/?quiet&${query.includes("keyboard") ? "" : `keyboard=${KEYBOARD}&`}${query}`,
		);
		await page.locator("[data-card], h1").first().waitFor();
		await rest(page, 500);
		await run?.(page);
	} catch (error) {
		failed += 1;
		console.log(`${picture}: ${error instanceof Error ? error.message.split("\n").slice(0, 2).join(" ") : error}`);
	}
	await rest(page, 450);
	await page.screenshot({ path: join(folder, `${picture}.png`), caret: "initial" });
	console.log(picture);
	await context.close();
}
await browser.close();
process.exit(failed === 0 ? 0 : 1);
