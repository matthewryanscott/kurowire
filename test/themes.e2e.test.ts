// The themes: chosen in the settings, on the grid or in all of Pi, on every page, and nothing left of one once it is off.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { sure } from "../sure.ts";
import { deepField } from "../themes/deep-field.ts";
import { neon } from "../themes/neon.ts";
import { sheetOf } from "../themes/sheet.ts";
import { type Desk, desk } from "./desk.ts";
import { dialog, item, panel, section, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";
import "./proof.ts";

const tile = (id: string) => `[data-kurowire-theme-choice="${id}"]`;
const where = (which: "grid" | "all") => `[data-kurowire-theme-where="${which}"]`;
const [GROUND, SOFTER] = [neon.grounds.ground, neon.large.ground];
const WORN = 'html[data-kurowire-theme="neon"]';
const ALL = "html[data-kurowire-theme-all]";

if (process.env.PI_ROAM_BROWSER_TESTS === "1") {
	describe("the themes on the page", () => {
		let d: Desk;
		let h: Hands;
		let w: World;
		before(async () => {
			d = await desk();
			({ h, w } = d);
			await w.makeSession("Solo");
		});
		after(() => d?.close());

		/** What colour `what` has behind it, as the page names it there. */
		const ground = (what = "html") =>
			h.js<string>(
				`getComputedStyle(document.querySelector(${JSON.stringify(what)})).getPropertyValue("--semantic-color-background-canvas").trim()`,
			);
		/** How many stylesheets of a theme the page has. */
		const sheets = () =>
			h.js<number>(
				'document.adoptedStyleSheets.filter((sheet) => [...sheet.cssRules].some(({ cssText }) => cssText.includes("data-kurowire-theme"))).length',
			);
		const scheme = () => h.js<string | null>(`document.documentElement.getAttribute("data-color-scheme")`);
		const chosen = () =>
			h.js<string>(`document.activeElement.closest("[data-kurowire-theme-choice]")?.dataset.kurowireThemeChoice`);
		const look = async () => {
			await h.click("[data-kurowire-settings]");
			await h.click(section("look"));
			await h.there(panel("look"));
		};
		const leave = async () => {
			await h.key("Escape");
			await h.gone(panel("look"));
		};

		it("are chosen from a piece of grid in each, shown at once in all of Pi, on the grid alone if one says so", async () => {
			const calm = await ground();
			await look();
			assert.equal(await h.js(`document.querySelector('${tile("pi")} input').checked`), true);
			// Pi's own look is everywhere: there is nothing to say of where it goes.
			assert.equal(await h.count("[data-kurowire-theme-where]"), 0);
			// Each piece is in its own colours, whatever the window around it wears.
			const pieces = async () => [await ground(`${tile("pi")} > span`), await ground(`${tile("neon")} > span`)];
			assert.deepEqual(await pieces(), [calm, GROUND]);
			await h.click(tile("neon"));
			await h.there(WORN);
			await h.there(ALL);
			assert.deepEqual([await ground(), await ground(panel("look")), await scheme()], [GROUND, GROUND, "dark"]);
			assert.equal(await h.js(`document.querySelector('meta[name="theme-color"]').content`), GROUND);
			await h.click(where("grid"));
			await h.gone(ALL);
			assert.deepEqual([await ground(), await ground(panel("look"))], [calm, GROUND]);
			await h.click(where("all"));
			await h.there(ALL);
			await leave();
			await look();
			assert.deepEqual(await pieces(), [calm, GROUND]);
			assert.deepEqual([await ground(), await scheme()], [GROUND, "dark"]);
			await leave();
		});
		it("are there from a page's first frame, on one without a grid too, a session on softer ground", async () => {
			await h.click(text("nav a", "Solo"));
			await h.there("[data-coding-session]");
			await h.see(`document.querySelector("[data-kurowire-stage]") === null`);
			assert.deepEqual([await ground(), await ground("[data-coding-session]")], [GROUND, SOFTER]);
			await h.page.browser.call("Page.addScriptToEvaluateOnNewDocument", {
				source: `requestAnimationFrame(() => {
					const root = document.documentElement;
					window.first = getComputedStyle(root).getPropertyValue("--semantic-color-background-canvas").trim();
					window.firstTheme = root.dataset.kurowireTheme ?? null;
				});`,
			});
			await h.page.browser.reload();
			await h.there("[data-coding-session]");
			assert.equal(await h.js("window.first"), GROUND);
			// What the head put on made way for the theme itself.
			assert.equal(await sheets(), 1);
			assert.equal(await ground(), GROUND);
		});
		it("take over what was chosen while there was one switch, from the first frame on", async () => {
			const former = JSON.stringify(sheetOf(neon).replaceAll("data-kurowire-theme", "data-kurowire-neon"));
			/** As a browser was left by the switch: where neon goes was chosen, or never. */
			const was = async (chose: "on" | "off" | undefined) => {
				await h.js(`(() => {
					for (const key of Object.keys(localStorage)) if (/kurowire\\.theme/u.test(key)) localStorage.removeItem(key);
					localStorage.setItem("pasevin.kurowire.neon", "on");
					${chose === undefined ? "" : `localStorage.setItem("pasevin.kurowire.neon-all", "${chose}");`}
					${chose === "on" ? `localStorage.setItem("pasevin.kurowire.neon-rules", ${former});` : ""}
				})()`);
				await h.page.browser.reload();
				await h.there("[data-coding-session]");
				await h.there(WORN);
			};
			await was("on");
			assert.deepEqual([await h.js("window.first"), await h.js("window.firstTheme")], [GROUND, "neon"]);
			await h.there(ALL);
			assert.deepEqual(
				await h.js(`Object.keys(localStorage).filter((key) => key.startsWith("pasevin.kurowire.neon"))`),
				[],
			);
			await was("off");
			assert.equal(await h.count(ALL), 0);
			await was(undefined);
			await h.there(ALL);
		});
		it("leave nothing on the page once they are off, and Pi's own light or dark as Pi has it", async () => {
			await h.js(`document.documentElement.setAttribute("data-color-scheme", "light")`);
			assert.equal(await scheme(), "dark");
			// The next page's head says so before Pi does, and still it is given back.
			await h.page.browser.reload();
			await h.there("[data-coding-session]");
			await h.js(`document.documentElement.setAttribute("data-color-scheme", "light")`);
			assert.equal(await scheme(), "dark");
			await h.click(text("nav a", "Kurowire"));
			await h.there("[data-kurowire-stage]");
			await look();
			await h.click(where("grid"));
			await h.gone(ALL);
			assert.equal(await scheme(), "light");
			assert.notEqual(await ground(), GROUND);
			assert.equal(await h.count("meta[data-kurowire-bar]"), 0);
			// Where it goes is kept for the next theme; Pi's own look goes everywhere.
			await h.click(where("all"));
			await h.there(ALL);
			await h.click(tile("pi"));
			await h.gone("html[data-kurowire-theme]");
			await h.gone(ALL);
			assert.equal(await sheets(), 0);
			await leave();
			await h.page.browser.reload();
			await h.there("[data-kurowire-stage]");
			assert.notEqual(await h.js("window.first"), GROUND);
			assert.deepEqual([await sheets(), await h.js("window.firstTheme")], [0, null]);
		});
		it("are light or dark as Pi is where they have a day and a night, or held at one", async () => {
			const [night, day] = [deepField, sure(deepField.day)].map(({ grounds }) => grounds.ground);
			const light = (which: string) => `[data-kurowire-theme-light="${which}"]`;
			await h.js(`document.documentElement.removeAttribute("data-color-scheme")`);
			await look();
			await h.click(tile("deep-field"));
			await h.there(ALL);
			const bar = () => h.js(`document.querySelector('meta[name="theme-color"]').content`);
			assert.deepEqual([await ground(), await scheme(), await bar()], [day, null, day]);
			await h.page.browser.colorScheme("dark");
			await h.see(`document.querySelector('meta[name="theme-color"]').content === "${night}"`);
			assert.equal(await ground(), night);
			// Pi's own setting is over the device's.
			await h.js(`document.documentElement.setAttribute("data-color-scheme", "light")`);
			await h.see(`document.querySelector('meta[name="theme-color"]').content === "${day}"`);
			assert.equal(await ground(), day);
			await h.click(light("dark"));
			assert.deepEqual([await ground(), await scheme()], [night, "dark"]);
			assert.equal(await ground(`${tile("deep-field")} > span`), night);
			await h.click(light("light"));
			assert.deepEqual([await ground(), await scheme()], [day, "light"]);
			await h.click(light("pi"));
			assert.deepEqual([await ground(), await scheme()], [day, "light"]);
			await h.page.browser.colorScheme("light");
			await h.js(`document.documentElement.removeAttribute("data-color-scheme")`);
			await h.click(tile("neon"));
			// Neon has no day.
			await h.gone(light("pi"));
			await h.click(tile("pi"));
			await h.gone(ALL);
			assert.equal(await scheme(), null);
			await leave();
		});
		it("are chosen by the arrows, and named and described to a screen reader", async () => {
			await look();
			await h.js(`document.querySelector('${tile("pi")} input').focus()`);
			await h.key("ArrowRight");
			await h.there(WORN);
			assert.equal(await chosen(), "neon");
			for (const next of ["deep-field", "flight-plan", "pi"]) {
				await h.key("ArrowRight");
				assert.equal(await chosen(), next);
			}
			await h.gone(WORN);
			for (const _ of ["flight-plan", "deep-field", "neon"]) {
				await h.key("ArrowLeft");
			}
			await h.there(WORN);
			assert.equal(await h.js("document.activeElement.type"), "radio");
			assert.equal(await h.js("document.activeElement.getAttribute('aria-label')"), `${neon.name}. ${neon.hint}`);
			await leave();
			await h.gridKey("N", { shift: true });
			await h.gone(WORN);
			// Back to the one there was.
			await h.gridKey("N", { shift: true });
			await h.there(WORN);
			await h.gridKey("N", { shift: true });
			await h.gone(WORN);
		});
		it("are opened from the dock's menu and from Pi's command menu", async () => {
			await h.click("[data-kurowire-more]");
			await h.click(item("Theme…"));
			await h.there(panel("look"));
			await leave();
			await h.gridKey("k", { meta: true });
			await h.write("Kurowire theme");
			const row = `js:[...document.querySelectorAll('[data-command-menu] [role="option"]')].find((each) => each.textContent.includes("Kurowire theme…"))`;
			await h.click(row);
			await h.there(panel("look"));
			await leave();
			await h.gone(dialog("settings"));
		});
		it("have room for a dozen, side by side in even rows", async () => {
			await look();
			const boxes = await h.js<readonly { x: number; y: number; w: number; right: number }[]>(`(() => {
				const all = document.querySelector('${tile("pi")}').parentElement;
				const more = Array.from({ length: 8 }, () => all.lastElementChild.cloneNode(true));
				all.append(...more);
				const found = [...all.children].map((each) => each.getBoundingClientRect());
				for (const each of more) each.remove();
				return found.map(({ x, y, width, right }) => ({ x, y, w: Math.round(width), right }));
			})()`);
			assert.equal(new Set(boxes.map(({ w: wide }) => wide)).size, 1);
			assert.equal(new Set(boxes.map(({ y }) => Math.round(y))).size, 3);
			const { right } = await h.box(panel("look"));
			assert.ok(sure(boxes.at(-1)).right <= right + 1);
			await leave();
		});
		it("wrote no error to the page", () => noErrors(h));
	});
}
