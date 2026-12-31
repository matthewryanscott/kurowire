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
import { morning } from "./kit.ts";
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

/** What is in `clip`, twice as fine once more: one sees it from so near. */
async function near(page: Page, clip: Box): Promise<void> {
	const eye = await page.context().newCDPSession(page);
	const { data } = await eye.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 2 } });
	await writeFile(join(OUT, "near.png"), data, "base64");
	await eye.detach();
}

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
		timezoneId: morning(),
	});
	await window.addInitScript(`Object.assign(localStorage, ${JSON.stringify(kept)})`);
	const page = await window.newPage();
	await page.goto(address, { timeout: 90_000 });
	await page.locator(STAGE).first().waitFor({ timeout: 90_000 });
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

/** How far one agent's page is from the next, and the element they lie in (phone/pager.tsx). */
const PITCH = 390 + 14;
const PAGER = `document.querySelector("[data-kurowire-pager]")`;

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
	// Who comes next as one swipes.
	await phone.evaluate(`${PAGER}.scrollBy({ left: ${PITCH}, behavior: "instant" })`);
	await nap(2500);
	await shot(phone, "next");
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

/** Half of a swipe from Vera to the next one, with the thumb that does it. */
async function swipes(phone: Page): Promise<void> {
	await phone.locator(`${STAGE} [data-kurowire-name="Vera"]`).first().tap();
	await nap(2500);
	await phone.evaluate(`{
		const thumb = document.createElement("div");
		thumb.style.cssText = "position:fixed;z-index:2147483647;left:107px;top:350px;width:43px;height:43px;border:1.5px solid #fff;border-radius:50%;background:rgb(255 255 255 / 34%)";
		document.body.append(thumb);
		// It would take a page that is held for a picture for one that has come to rest.
		addEventListener("scrollend", (event) => event.stopImmediatePropagation(), true);
		const later = window.setTimeout;
		window.setTimeout = (run, ms, ...more) => (ms === 160 ? 0 : later(run, ms, ...more));
		${PAGER}.style.scrollSnapType = "none";
		${PAGER}.scrollLeft += ${PITCH / 2};
	}`);
	await nap(300);
	await shot(phone, "swipes");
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
	await near(desk.page, piece(268, 276, 561, 330));
	await shot(desk.page, "mika-asks", mika);
	await shot(phone.page, "map");
	await answers(phone.page);
	await shot(desk.page, "mika-goes-on", mika);
	await handles(phone.page);
	await swipes(phone.page);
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
	await page.addStyleTag({ content: ".wire, .says { display: none }" });
	const turn = page.locator(".picture");
	await turn.scrollIntoViewIfNeeded();
	await page.evaluate(`document.querySelectorAll(".picture img").forEach((one) => (one.loading = "eager"))`);
	await page.waitForFunction(
		`[...document.querySelectorAll(".picture img")].every(({ complete, naturalWidth }) => complete && naturalWidth > 0)`,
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
