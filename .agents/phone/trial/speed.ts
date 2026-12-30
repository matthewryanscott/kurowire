// How it moves on a slow phone: the trial in Chromium with its processor slowed down six times, under real touches.
// `node .agents/phone/trial/speed.ts [slower]`. The same moves in the sector with ten cards, and in the one with three hundred.

import { chromium } from "playwright-core";
import { HEIGHTS, openTrial } from "./open.ts";

const slower = Number(process.argv[2] ?? 6);
const browser = await chromium.launch({
	...(process.env.CHROMIUM_BIN === undefined ? {} : { executablePath: process.env.CHROMIUM_BIN }),
});
interface Moved {
	readonly what: string;
	readonly of?: string;
	readonly pictures?: number;
	readonly middle?: number;
	readonly slowest?: number;
	readonly late?: number;
	readonly first?: number;
}
for (const sector of ["core", "fleet"]) {
	const context = await browser.newContext({
		viewport: { width: 390, height: HEIGHTS.radius },
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		colorScheme: "dark",
	});
	const page = await openTrial(context, "radius", `sector=${sector}`);
	const [whole] = context.pages();
	if (whole === undefined) {
		throw new Error("no page");
	}
	const cdp = await context.newCDPSession(whole);
	await page.waitForTimeout(800);
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: slower });
	await cdp.send("Performance.enable");
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...on: { x: number; y: number }[]) =>
		cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.map((at, id) => ({ ...at, id })) });
	const spent = async () => {
		const { metrics } = await cdp.send("Performance.getMetrics");
		const of = (name: string) => (metrics.find((each) => each.name === name)?.value ?? 0) * 1000;
		return {
			script: of("ScriptDuration"),
			layout: of("LayoutDuration"),
			style: of("RecalcStyleDuration"),
			all: of("TaskDuration"),
		};
	};
	const moves: Readonly<Record<string, () => Promise<unknown>>> = {
		pan: async () => {
			await touch("touchStart", { x: 320, y: 560 });
			for (let n = 1; n <= 40; n++) {
				await touch("touchMove", { x: 320 - n * 6, y: 560 - n * 7 });
				await page.waitForTimeout(8);
			}
			await touch("touchEnd");
		},
		pinch: async () => {
			await touch("touchStart", { x: 165, y: 400 }, { x: 225, y: 440 });
			for (let n = 1; n <= 40; n++) {
				await touch("touchMove", { x: 165 - n * 3, y: 400 - n * 2 }, { x: 225 + n * 3, y: 440 + n * 2 });
				await page.waitForTimeout(8);
			}
			await touch("touchEnd");
		},
		open: async () => {
			await page.evaluate(() => {
				const { stage } = globalThis as unknown as { stage: { boxes: Map<string, unknown>; begin: (id: string) => void } };
				stage.begin([...stage.boxes.keys()][1] ?? "");
			});
			await page.waitForTimeout(300);
			// The one in the middle of the screen, or near it.
			const at = await page.evaluate(() => {
				for (let y = 420; y < 700; y += 20) {
					for (const x of [195, 120, 270, 60, 330]) {
						if (document.elementFromPoint(x, y)?.closest("[data-card]")) {
							return { x, y };
						}
					}
				}
				return { x: 195, y: 420 };
			});
			await page.touchscreen.tap(at.x, at.y);
		},
		swipe: async () => {
			await touch("touchStart", { x: 330, y: 480 });
			for (let n = 1; n <= 24; n++) {
				await touch("touchMove", { x: 330 - n * 11, y: 480 });
				await page.waitForTimeout(8);
			}
			await touch("touchEnd");
		},
	};
	for (const [name, move] of Object.entries(moves)) {
		const before = await spent();
		await page.evaluate(() => ((globalThis as unknown as { measured: unknown[] }).measured.length = 0));
		await move();
		await page.waitForTimeout(1500);
		const after = await spent();
		const all = await page.evaluate(() => (globalThis as unknown as { measured: Moved[] }).measured);
		const moved = all.filter(({ what }) => what === "moved");
		const cost = Object.fromEntries(
			Object.entries(after).map(([key, value]) => [key, Math.round(value - before[key as keyof typeof before])]),
		);
		console.log(
			sector,
			name,
			JSON.stringify(
				moved.map(({ of, pictures, middle, slowest, late, first }) => ({
					of,
					pictures,
					middle,
					slowest,
					late,
					first,
				})),
			),
			JSON.stringify(cost),
		);
	}
	const { cards, all } = await page.evaluate(() => ({
		cards: document.querySelectorAll("[data-card]").length,
		all: document.querySelectorAll("*").length,
	}));
	console.log(sector, `${cards} cards drawn, ${all} elements`);
	await context.close();
}
await browser.close();
