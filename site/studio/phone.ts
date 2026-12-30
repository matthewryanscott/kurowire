// The pictures of the page's part about the phone, and of the documentation's page about it: one grid at one moment, on a
// desk and on a phone, before and after somebody answers with a thumb. All of it is the app's, on a Pi of its own.
//
//   node --import @earendil-works/pi-roam/v1/testing/register site/studio/phone.ts          into site/footage/phone
//   node --import … site/studio/phone.ts docs          once site/build.sh made them light: two more, from the page itself
//
// Needs CHROMIUM_BIN.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BACKGROUND_CONTEXT as context, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { targetPath, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Browser, chromium, type Page } from "playwright-core";
import { sure } from "../../sure.ts";
import { modelsNamed, pluginCopy, world } from "../../test/kit.ts";
import { MODELS, PROJECT } from "./cast.ts";
import { KEPT } from "./inpage.ts";
import { inHand } from "./scenes/hand.ts";

const OUT = fileURLToPath(new URL("../footage/phone/", import.meta.url));
const SITE = new URL("../index.html", import.meta.url);

/** A window: how large, how fine, and how much of the grid it shows, around which height of it. */
interface View {
	readonly width: number;
	readonly height: number;
	readonly fine: number;
	readonly phone: boolean;
	readonly zoom: number;
	readonly middle: number;
}
/** With Pi's list folded and its bar above, the grid has 1440 by 810 of it. */
const DESK: View = { width: 1561, height: 850, fine: 2, phone: false, zoom: 0.33, middle: 1090 };
const PHONE: View = { width: 390, height: 800, fine: 3, phone: true, zoom: 0.3, middle: 1080 };

interface Box {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}
const STAGE = "[data-kurowire-stage]";
const HERE = "[data-kurowire-page]:not([inert])";
const SEND = /^Send/u;
const boxOf = async (page: Page, selector: string): Promise<Box> =>
	sure(await page.locator(selector).first().boundingBox());
const wider = ({ x, y, width, height }: Box, by: number): Box => ({
	x: x - by,
	y: y - by,
	width: width + 2 * by,
	height: height + 2 * by,
});
const middleOf = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });
/** All of `page`, or what is in `clip`, as `name`. */
const shot = async (page: Page, name: string, clip?: Box): Promise<void> => {
	await page.screenshot({ path: join(OUT, `${name}.png`), ...(clip === undefined ? {} : { clip }) });
};

/** Has an answer of a script be words with a call after them, as a model gives it. */
async function speaks(provider: string): Promise<string> {
	const file = join(provider, "worker.ts");
	const text = await readFile(file, "utf8");
	const plain = "if (!answer.startsWith(CALL_PREFIX)) return fauxAssistantMessage(answer);";
	if (!text.includes(plain)) {
		throw new Error("the test model provider's worker.ts changed");
	}
	const both = `const at = answer.indexOf(CALL_PREFIX);
	if (at > 0) {
		const { content } = answerOf(answer.slice(at));
		return fauxAssistantMessage([{ type: "text", text: answer.slice(0, at).trim() }, ...(content as [])], { stopReason: "toolUse" });
	}
	${plain}`;
	await writeFile(file, text.replace(plain, both));
	return provider;
}

/** The grid at `address` as `view` shows it, in Neon, for whoever has seen everything else before. */
async function open(browser: Browser, address: string, view: View, kept: Readonly<Record<string, string>>) {
	const { width, height, fine, phone, zoom, middle } = view;
	const window = await browser.newContext({
		viewport: { width, height },
		deviceScaleFactor: fine,
		isMobile: phone,
		hasTouch: phone,
		colorScheme: "dark",
	});
	await window.addInitScript(`Object.assign(localStorage, ${JSON.stringify(kept)})`);
	const page = await window.newPage();
	await page.goto(address);
	await page.locator(STAGE).first().waitFor();
	await nap(3000);
	if (!phone) {
		await page.locator('button[aria-label*="sidebar" i]').first().click();
		await page.mouse.move(2, 2);
		await nap(700);
	}
	const stage = await boxOf(page, STAGE);
	const from = { x: -stage.width / 2 / zoom, y: middle - stage.height / 2 / zoom, zoom };
	await page.evaluate(KEPT);
	await page.evaluate(`studioKept((one) => typeof one.zoomBy === "function").jump(${JSON.stringify(from)})`);
	await nap(1600);
	return { page, stage };
}

/** What a thumb does on the phone: opens the card that asks, picks an answer, sends it. */
async function answers(phone: Page): Promise<void> {
	await phone.locator(`${STAGE} [data-kurowire-name="Mika"]`).first().tap();
	await nap(3000);
	await shot(phone, "asks");
	const choice = `${HERE} [data-kurowire-choice]`;
	await phone.locator(choice).first().tap();
	await nap(700);
	await shot(phone, "picked", wider(await boxOf(phone, choice), 2));
	const send = phone.locator(`${HERE} button`).filter({ hasText: SEND }).last();
	await shot(phone, "send", wider(sure(await send.boundingBox()), 2));
	await send.tap();
	await nap(4500);
	await shot(phone, "sent");
	await phone.locator("[data-kurowire-back]").first().tap();
	await nap(1200);
}

/** Holds Vera's card over a cell, as a thumb does, and puts it back; then opens the sheet with everything else. */
async function handles(phone: Page): Promise<void> {
	const from = middleOf(await boxOf(phone, `${STAGE} [data-kurowire-name="Vera"]`));
	const to = middleOf(
		await boxOf(phone, `${STAGE} [data-kurowire-name="Rehearsal"], ${STAGE} [data-kurowire-cell-name="Rehearsal"]`),
	);
	const hand = await phone.context().newCDPSession(phone);
	const touch = (type: "touchEnd" | "touchMove" | "touchStart", ...points: readonly { x: number; y: number }[]) =>
		hand.send("Input.dispatchTouchEvent", { type, touchPoints: [...points] });
	await touch("touchStart", from);
	await nap(700);
	for (let step = 1; step <= 12; step++) {
		const at = step / 12;
		await touch("touchMove", { x: from.x + (to.x + 34 - from.x) * at, y: from.y + (to.y - 26 - from.y) * at });
		await nap(30);
	}
	await nap(1600);
	await shot(phone, "holds");
	// Back where it was: nothing has happened.
	await touch("touchMove", from);
	await nap(200);
	await touch("touchEnd");
	await nap(900);
	await phone.keyboard.press("Escape");
	await nap(900);
	await phone.locator('[aria-label="Everything else"]').first().tap();
	await nap(1400);
	await shot(phone, "everything");
	await phone.goBack();
	await nap(1200);
}

/** What stands beside the words of the page: four to five, from the top of the phone. */
const BESIDE: Box = { x: 0, y: 0, width: 390, height: 487.5 };
/**
 * The thumb, drawn over the page; and the pager waits while it is held for a picture, instead of coming to rest: it does so
 * by the browser's word, or where nothing has moved for so many milliseconds (`RESTS` in phone/pager.tsx).
 */
const THUMB = `{
	const thumb = document.createElement("div");
	thumb.id = "thumb";
	thumb.style.cssText = "position:fixed;z-index:2147483647;left:-23px;top:-23px;width:43px;height:43px;border:1.5px solid #fff;border-radius:50%;background:rgb(255 255 255 / 34%);opacity:0;pointer-events:none";
	document.body.append(thumb);
	window.isHeld = false;
	addEventListener("scrollend", (event) => window.isHeld && event.stopImmediatePropagation(), true);
	const later = window.setTimeout;
	window.setTimeout = (run, ms, ...more) => (window.isHeld && ms === 160 ? 0 : later(run, ms, ...more));
}`;

/** Where a swipe is in picture `n` of its 26: how far the page has gone (1: all the way), and the thumb with it. */
function swiped(n: number): {
	readonly gone: number;
	readonly thumb: number;
	readonly seen: number;
	readonly size: number;
} {
	const [touches, pulls, glides] = [6, 10, 10];
	const pulled = Math.min(1, Math.max(0, (n - touches) / pulls));
	// The thumb takes it more than half of the way; then it goes on by itself.
	const by = 0.56 * (pulled < 0.5 ? 2 * pulled ** 2 : 1 - 2 * (1 - pulled) ** 2);
	const glided = Math.min(1, Math.max(0, (n - touches - pulls) / glides));
	return {
		gone: by + (1 - 0.56) * (1 - (1 - glided) ** 3),
		thumb: by,
		seen: glided > 0 ? Math.max(0, 1 - glided * 3) : Math.min(1, n / 4),
		size: glided > 0 ? 1 + glided : 1.4 - 0.4 * Math.min(1, n / 4),
	};
}

/** From Vera to the next one and back, picture by picture, 30 a second. */
async function swipes(phone: Page): Promise<void> {
	await rm(join(OUT, "swipe"), { recursive: true, force: true });
	await mkdir(join(OUT, "swipe"));
	await phone.locator(`${STAGE} [data-kurowire-name="Vera"]`).first().tap();
	await nap(2500);
	await phone.evaluate(THUMB);
	let pictures = 0;
	const picture = async (times: number) => {
		const seen = await phone.screenshot({ clip: BESIDE });
		for (let time = 0; time < times; time++) {
			pictures += 1;
			await writeFile(join(OUT, "swipe", `${String(pictures).padStart(3, "0")}.png`), seen);
		}
	};
	const pages = `document.querySelector("[data-kurowire-pager]")`;
	const pitch = 390 + 14;
	const begins = await phone.evaluate<number>(`${pages}.scrollLeft`);
	const goes = async (from: number, way: 1 | -1) => {
		await phone.evaluate(`window.isHeld = true; ${pages}.style.scrollSnapType = "none"`);
		for (let n = 0; n <= 26; n++) {
			const { gone, thumb, seen, size } = swiped(n);
			const x = (way === 1 ? 312 : 86) - way * thumb * pitch;
			await phone.evaluate(`{
				const thumb = document.getElementById("thumb");
				thumb.style.opacity = ${seen};
				thumb.style.transform = "translate(${x}px, 372px) scale(${size})";
				${pages}.scrollLeft = ${from + way * gone * pitch};
				${pages}.dispatchEvent(new Event("scroll"));
			}`);
			await picture(1);
			if (n === 13 && way === 1) {
				await shot(phone, "swipes");
				await shot(phone, "swipe-half", BESIDE);
			}
		}
		await phone.evaluate(`window.isHeld = false; ${pages}.style.removeProperty("scroll-snap-type");
			${pages}.dispatchEvent(new Event("scrollend"))`);
		await nap(900);
		await picture(38);
	};
	await picture(6);
	await goes(begins, 1);
	await goes(begins + pitch, -1);
	await phone.evaluate(`document.getElementById("thumb").remove()`);
}

/** Half an answer to Vera, with the phone's keyboard up: that is the phone's own, so a plain one is drawn below the page. */
async function writes(phone: Page): Promise<void> {
	const [keys, page] = [262, PHONE.height - 336];
	await phone.locator(`${HERE} [contenteditable]`).first().tap();
	await phone.setViewportSize({ width: PHONE.width, height: page });
	await nap(1200);
	await phone.keyboard.type("Yes, take it out. And tell Kaito t");
	await nap(700);
	const above = BESIDE.height - keys;
	const clip = { x: 0, y: page - above, width: PHONE.width, height: above };
	// The caret is there right after a key.
	await phone.keyboard.type("o");
	const seen = await phone.screenshot({ clip, caret: "initial" });
	const row = (letters: string) => letters.replaceAll(/\w/gu, "<b>$&</b>");
	const drawn = await phone.context().newPage();
	await drawn.setViewportSize({ width: PHONE.width, height: 488 });
	await drawn.setContent(`<meta name="viewport" content="width=device-width"><style>
		body { margin: 0; background: #2b2c31; font: 400 23px/42px -apple-system, "SF Pro Text", sans-serif; color: #fff }
		img { display: block; inline-size: 390px }
		p { display: flex; gap: 6px; margin: 0; padding: 0 3px 11px }
		b { flex: 1; font-weight: 400; text-align: center; background: #6b6c72; border-radius: 5px; box-shadow: 0 1px 0 #17181b }
		b.dark { background: #47484d; font-size: 16px }
	</style><img src="data:image/png;base64,${seen.toString("base64")}"><div style="padding-top: 12px">
	<p>${row("qwertyuiop")}</p><p style="padding-inline: 21px">${row("asdfghjkl")}</p>
	<p><b class="dark" style="flex: 1.4">⇧</b>${row("zxcvbnm")}<b class="dark" style="flex: 1.4">⌫</b></p>
	<p><b class="dark" style="flex: 1.2">123</b><b style="flex: 3; font-size: 16px">space</b><b class="dark" style="flex: 1.2">return</b></p></div>`);
	await nap(300);
	await shot(drawn, "writes", BESIDE);
	await drawn.close();
	await phone.setViewportSize({ width: PHONE.width, height: PHONE.height });
}

async function take(browser: Browser): Promise<void> {
	await mkdir(OUT, { recursive: true });
	const [plugin, provider] = [await pluginCopy(), await speaks(await modelsNamed(MODELS, { named: "demo" }))];
	const t = await testServer({ plugins: [plugin], shipped: [provider], idleMs: 600_000 }, context);
	const slow = PROJECT.files["test/run.js"].replace("seconds ?? 1", "seconds ?? 7200");
	const w = await world(t, { ...PROJECT, files: { ...PROJECT.files, "test/run.js": slow } });
	const ids = await inHand(w);
	const { person, name } = w.owner;
	const { token } = await t.host.root(
		async (root) =>
			(await root.get(SignIns, {})).issue(
				{ person, name, provider: "test", subject: person, label: "phone", kind: "browser" },
				root,
			),
		context,
	);
	const path = targetPath([w.pi, w.home], { kind: "thing", workspace: w.home, thing: w.grid });
	const address = `http://127.0.0.1:${t.port}${path}`;
	const kept = {
		[SIGN_IN_STORAGE]: token,
		"pasevin.kurowire.theme": "neon",
		"pasevin.kurowire.rail": "folded",
		"pasevin.kurowire.hints": '["move","swipe","hold"]',
		...Object.fromEntries(
			[...ids.values()].map((id) => [`pasevin.kurowire.seen.${id}`, `${Date.now() + 3_600_000}`]),
		),
	};
	await nap(5000);
	const desk = await open(browser, address, DESK, kept);
	const phone = await open(browser, address, PHONE, kept);
	/** A piece of the desk that changes, as it lies on the picture of it (src/style/hand.css). */
	const piece = (x: number, y: number, width: number, height: number): Box => ({
		x: desk.stage.x + x,
		y: desk.stage.y + y,
		width,
		height,
	});
	const mika = piece(530, 400, 162, 142);
	await shot(desk.page, "desk", desk.stage);
	await shot(desk.page, "mika-asks", mika);
	await shot(phone.page, "map");
	await answers(phone.page);
	await shot(desk.page, "mika-goes-on", mika);
	await shot(desk.page, "six-running", piece(1115, 12, 313, 48));
	await handles(phone.page);
	await swipes(phone.page);
	await writes(phone.page);
	await w.close();
	await Promise.all([plugin, provider].map((each) => rm(each, { recursive: true, force: true })));
}

/** The end of the turn as the page shows it, and three phones side by side in the same body. */
async function documents(browser: Browser): Promise<void> {
	const page = await browser.newPage({
		viewport: { width: 1440, height: 900 },
		deviceScaleFactor: 1.5,
		reducedMotion: "reduce",
	});
	await page.goto(SITE.href);
	await page.evaluate("document.fonts.ready");
	await page.addStyleTag({ content: ".wire { display: none }" });
	const turn = page.locator(".turn-stage");
	await turn.scrollIntoViewIfNeeded();
	// Its pictures come once it is near.
	await page.waitForFunction(
		`[...document.querySelectorAll(".turn-stage img")].every(({ complete, naturalWidth }) => complete && naturalWidth > 0)`,
	);
	await nap(500);
	await turn.screenshot({ path: join(OUT, "../still-phone.png") });
	const three = ["holds", "swipes", "everything"].map(
		(name) =>
			`<div class="phone"><div class="glass"><img src="${pathToFileURL(join(OUT, `${name}.png`)).href}"></div><i class="rim"></i></div>`,
	);
	await page.evaluate(
		`document.body.innerHTML = ${JSON.stringify(`<main class="hand" style="--px: 0.94px; display: flex; justify-content: center; gap: 70px; padding: 30px 0"><style>.hand .phone { position: relative; inset: 0; transform: none } .hand .phone * { position: absolute } .hand .glass { inset: 0; inline-size: 100%; clip-path: inset(0 round calc(44 * var(--px))) } .hand .glass img { inline-size: 100% }</style>${three.join("")}</main>`)}`,
	);
	await nap(800);
	await page.screenshot({
		path: join(OUT, "../still-phone-thumb.png"),
		clip: { x: 0, y: 0, width: 1440, height: 810 },
	});
}

const chrome = await chromium.launch({ executablePath: sure(process.env.CHROMIUM_BIN) });
await (process.argv[2] === "docs" ? documents(chrome) : take(chrome));
await chrome.close();
// The server's sessions would keep this going.
process.exit(0);
