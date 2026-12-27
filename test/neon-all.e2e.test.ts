// Neon in all of Pi: a person's own switch on this device, on every page, and nothing left of it once it is off.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { type Desk, desk } from "./desk.ts";
import { panel, section, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";
import "./proof.ts";

if (process.env.PI_ROAM_BROWSER_TESTS === "1") {
	describe("neon in all of Pi", () => {
		let d: Desk;
		let h: Hands;
		let w: World;
		before(async () => {
			d = await desk();
			({ h, w } = d);
			await w.makeSession("Solo");
		});
		after(() => d?.close());

		const [GROUND, SOFTER] = ["#0e141d", "#121923"];
		const ALL = '[data-kurowire-toggle="neon-all"]';
		/** What colour `what` has behind it, as the page names it there. */
		const ground = (what = "html") =>
			h.js<string>(
				`getComputedStyle(document.querySelector(${JSON.stringify(what)})).getPropertyValue("--semantic-color-background-canvas").trim()`,
			);
		/** Whether the page still wears what its head put on before the stylesheets came. */
		const FROM_HEAD =
			'document.adoptedStyleSheets.some((sheet) => [...sheet.cssRules].some(({ cssText }) => cssText.includes("neon-all")))';
		const scheme = () => h.js<string | null>(`document.documentElement.getAttribute("data-color-scheme")`);
		const look = async () => {
			await h.click("[data-kurowire-settings]");
			await h.click(section("look"));
			await h.there(panel("look"));
		};
		const leave = async () => {
			await h.key("Escape");
			await h.gone(panel("look"));
		};

		it("needs neon, says so, and then has the sidebar and all else wear it", async () => {
			const calm = await ground();
			await look();
			await h.says(ALL, "It needs the neon theme, which is off.");
			assert.equal(await h.count(`${ALL} [role="switch"][data-disabled]`), 1);
			await h.click('[data-kurowire-toggle="neon"]');
			await h.says(ALL, "Only for you, on this device.");
			// The grid alone, until one says so.
			assert.equal(await ground(), calm);
			await h.click(ALL);
			await h.there("html[data-kurowire-neon-all]");
			assert.deepEqual([await ground(), await scheme()], [GROUND, "dark"]);
			assert.equal(await h.js(`document.querySelector('meta[name="theme-color"]').content`), GROUND);
			await leave();
		});
		it("is there from a page's first frame, on one without a grid too, a session on softer ground", async () => {
			await h.click(text("nav a", "Solo"));
			await h.there("[data-coding-session]");
			await h.see(`document.querySelector("[data-kurowire-stage]") === null`);
			assert.deepEqual([await ground(), await ground("[data-coding-session]")], [GROUND, SOFTER]);
			await h.page.browser.call("Page.addScriptToEvaluateOnNewDocument", {
				source: `requestAnimationFrame(() => {
					const root = document.documentElement;
					window.first = getComputedStyle(root).getPropertyValue("--semantic-color-background-canvas").trim();
				});`,
			});
			await h.page.browser.reload();
			await h.there("[data-coding-session]");
			assert.equal(await h.js("window.first"), GROUND);
			// The page has the stylesheet by now, and no second one from its head.
			await h.see(`!${FROM_HEAD}`);
			assert.equal(await ground(), GROUND);
		});
		it("leaves nothing on the page once it is off, and Pi's own light or dark as Pi has it", async () => {
			await h.js(`document.documentElement.setAttribute("data-color-scheme", "light")`);
			assert.equal(await scheme(), "dark");
			await h.click(text("nav a", "Kurowire"));
			await h.there("[data-kurowire-stage]");
			await look();
			await h.click(ALL);
			await h.gone("html[data-kurowire-neon-all]");
			assert.equal(await scheme(), "light");
			assert.notEqual(await ground(), GROUND);
			assert.equal(await h.count("meta[data-kurowire-bar]"), 0);
			// On again, it goes with neon itself.
			await h.click(ALL);
			await h.there("html[data-kurowire-neon-all]");
			await h.click('[data-kurowire-toggle="neon"]');
			await h.gone("html[data-kurowire-neon-all]");
			await leave();
			await h.page.browser.reload();
			await h.there("[data-kurowire-stage]");
			assert.notEqual(await h.js("window.first"), GROUND);
			assert.equal(await h.js(FROM_HEAD), false);
		});
		it("wrote no error to the page", () => noErrors(h));
	});
}
