// A page to measure: a browser of its own, as a desktop or as a phone, that keeps how long each of its pictures took.
import { type Browser, type BrowserContext, type CDPSession, chromium, type Page, webkit } from "playwright-core";
import type { Loaded } from "../../../../../test/speed.ts";
import { chromium as chromiumPath } from "../bench.ts";

/** What the page is looked at with. */
export interface Device {
	readonly name: string;
	readonly engine: "chromium" | "webkit";
	readonly phone: boolean;
	/** How many times slower its processor is made; 1: as it is. */
	readonly slowed: number;
}
export const DESKTOP: Device = { name: "desktop", engine: "chromium", phone: false, slowed: 1 };
export const PHONE: Device = { name: "phone", engine: "chromium", phone: true, slowed: 6 };
export const SAFARI: Device = { name: "desktop, WebKit", engine: "webkit", phone: false, slowed: 1 };
export const SAFARI_PHONE: Device = { name: "phone, WebKit", engine: "webkit", phone: true, slowed: 1 };

const SIZE = {
	desktop: { viewport: { width: 1680, height: 980 }, deviceScaleFactor: 2 },
	phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

/** Has it draw with the machine's own graphics, as people's browsers do, though it has no window. */
const GPU: Partial<Record<NodeJS.Platform, string>> = {
	darwin: "--use-angle=metal --enable-gpu-rasterization --ignore-gpu-blocklist",
};

/** One picture: when it began, how long the page worked on it, and how long after the one before it began. */
export interface Picture {
	readonly at: number;
	work: number;
	readonly gap: number;
}
/** What stood on the grid at `at`: its cards, those whose conversation is drawn, and all elements of the page. */
export interface Stood {
	readonly at: number;
	readonly cards: number;
	readonly shown: number;
}
/** What the page keeps while it is measured. */
export interface Kept {
	pictures: Picture[];
	stood: Stood[];
	on: boolean;
	counting: boolean;
	start: (counting?: boolean) => void;
	/** Answers once `is` holds, how long after the press that began it, the picture that shows it included. */
	since: (is: string) => Promise<number>;
	/** Follows where what `selector` finds stands in each picture, and where the pointer went meanwhile, until it is called. */
	follow: (selector: string) => void;
	followed: () => Followed;
}
/** Where something was, and when. */
export interface Spot {
	readonly at: number;
	readonly x: number;
	readonly y: number;
}
export interface Followed {
	readonly pointer: readonly Spot[];
	readonly item: readonly Spot[];
}
export type Watched = typeof globalThis & { speed: Kept };

/** Runs on the page before anything of its own. */
function watch(): void {
	const channel = new MessageChannel();
	let last = 0;
	const speed: Kept = {
		pictures: [],
		stood: [],
		on: true,
		counting: true,
		start: (counting = false) => {
			speed.pictures = [];
			speed.stood = [];
			speed.counting = counting;
			last = 0;
			if (!speed.on) {
				speed.on = true;
				requestAnimationFrame(tick);
			}
		},
		since: (is) =>
			new Promise((answer) => {
				const holds = new Function(`return ${is}`) as () => boolean;
				const begin = ({ timeStamp }: Event) => {
					const look = () => {
						if (!holds()) {
							requestAnimationFrame(look);
							return;
						}
						const drawn = new MessageChannel();
						drawn.port1.onmessage = () => answer(performance.now() - timeStamp);
						requestAnimationFrame(() => drawn.port2.postMessage(0));
					};
					requestAnimationFrame(look);
				};
				addEventListener("pointerdown", begin, { capture: true, once: true });
			}),
		follow: () => undefined,
		followed: () => ({ pointer: [], item: [] }),
	};
	// What is posted while a picture is made is heard right after it.
	const seen = { pointer: [] as Spot[], item: [] as Spot[], selector: "" };
	/** Notes where it stands now. */
	const stand = () => {
		const box = document.querySelector(seen.selector)?.getBoundingClientRect();
		if (box !== undefined) {
			seen.item.push({ at: performance.now(), x: box.x, y: box.y });
		}
	};
	const onMove = (event: PointerEvent) => {
		// All the places it was at since the last one the page heard of, each with its time.
		const all = event.getCoalescedEvents?.() ?? [];
		for (const { timeStamp, clientX, clientY } of all.length === 0 ? [event] : all) {
			seen.pointer.push({ at: timeStamp, x: clientX, y: clientY });
		}
	};
	speed.follow = (selector) => {
		[seen.pointer, seen.item, seen.selector] = [[], [], selector];
		stand();
		addEventListener("pointermove", onMove, { capture: true, passive: true });
	};
	speed.followed = () => {
		removeEventListener("pointermove", onMove, { capture: true });
		seen.selector = "";
		return { pointer: seen.pointer, item: seen.item };
	};
	channel.port1.onmessage = () => {
		const picture = speed.pictures.at(-1);
		if (picture !== undefined) {
			picture.work = performance.now() - picture.at;
		}
		if (seen.selector !== "") {
			stand();
		}
	};
	const count = (selector: string) => document.querySelectorAll(selector).length;
	const tick = (at: number) => {
		if (!speed.on) {
			return;
		}
		speed.pictures.push({ at, work: 0, gap: last === 0 ? 0 : at - last });
		last = at;
		channel.port2.postMessage(0);
		if (speed.counting) {
			const cards = count("[data-kurowire-card], [data-kurowire-cell], [data-kurowire-group]");
			const shown = count(
				'[data-shows="shown"] :is([data-transcript-scroller], [data-kurowire-still], [data-markdown-documents-view])',
			);
			const before = speed.stood.at(-1);
			if (before?.cards !== cards || before.shown !== shown) {
				speed.stood.push({ at: performance.now(), cards, shown });
			}
		}
		requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
	(globalThis as Watched).speed = speed;
}

/** A page of a browser of its own, signed in as the grid's owner. */
export class Watching {
	readonly device: Device;
	readonly page: Page;
	readonly #browser: Browser;
	readonly #context: BrowserContext;
	readonly #cdp: CDPSession | undefined;
	readonly errors: string[] = [];

	private constructor(
		device: Device,
		{
			browser,
			context,
			page,
			cdp,
		}: {
			readonly browser: Browser;
			readonly context: BrowserContext;
			readonly page: Page;
			readonly cdp: CDPSession | undefined;
		},
	) {
		this.device = device;
		this.page = page;
		this.#browser = browser;
		this.#context = context;
		this.#cdp = cdp;
		page.on("pageerror", (error) => this.errors.push(error.message));
	}

	static async open(device: Device, { signedIn }: Pick<Loaded, "signedIn">): Promise<Watching> {
		const path = chromiumPath();
		const browser =
			device.engine === "webkit"
				? await webkit.launch()
				: await chromium.launch({
						...(path === undefined ? {} : { executablePath: path }),
						args: (process.env.SPEED_FLAGS ?? GPU[process.platform] ?? "").split(" ").filter(Boolean),
					});
		const context = await browser.newContext(SIZE[device.phone ? "phone" : "desktop"]);
		await context.addInitScript((all) => {
			for (const [key, value] of Object.entries(all)) {
				localStorage.setItem(key, value);
			}
		}, signedIn);
		await context.addInitScript(watch);
		const page = await context.newPage();
		page.setDefaultTimeout(120_000);
		const cdp = device.engine === "chromium" ? await context.newCDPSession(page) : undefined;
		await cdp?.send("Performance.enable");
		const watching = new Watching(device, { browser, context, page, cdp });
		await watching.slow(true);
		return watching;
	}

	/** The browser's own tools; Chromium has them alone. */
	get cdp(): CDPSession {
		if (this.#cdp === undefined) {
			throw new Error("only Chromium has these");
		}
		return this.#cdp;
	}
	get hasTools(): boolean {
		return this.#cdp !== undefined;
	}

	/** Has the processor be as slow as the device's, or as it is. */
	async slow(on: boolean): Promise<void> {
		if (this.device.slowed > 1) {
			await this.cdp.send("Emulation.setCPUThrottlingRate", { rate: on ? this.device.slowed : 1 });
		}
	}

	start = (counting = false) => this.page.evaluate((all) => (globalThis as Watched).speed.start(all), counting);
	/** What was kept since `start`; it goes on. */
	kept = () =>
		this.page.evaluate(() => {
			const { pictures, stood } = (globalThis as Watched).speed;
			return { pictures, stood, now: performance.now() };
		});
	follow = (selector: string) => this.page.evaluate((what) => (globalThis as Watched).speed.follow(what), selector);
	followed = () => this.page.evaluate(() => (globalThis as Watched).speed.followed());
	/** Nothing is kept any more: the page is at rest where it has nothing to do. */
	rest = () =>
		this.page.evaluate(() => {
			(globalThis as Watched).speed.on = false;
		});

	/** Waits until the grid stands: no card and no conversation came for `quiet` ms. */
	async stands(quiet = 1500, most = 120_000): Promise<void> {
		await this.page.waitForFunction(
			([ms]) => {
				const { stood } = (globalThis as Partial<Watched>).speed ?? { stood: [] };
				const last = stood.at(-1);
				return last !== undefined && last.cards > 0 && performance.now() - last.at > ms;
			},
			[quiet] as const,
			{ timeout: most, polling: 100 },
		);
	}

	async close(): Promise<void> {
		await this.#context.close();
		await this.#browser.close();
	}
}
