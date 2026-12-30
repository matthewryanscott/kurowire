// Kurowire's settings, all in one window: its sections by the mouse and the keys, what isn't saved in them, and who may
// only look.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, until, withTicks } from "@earendil-works/pi-roam/v1";
import { GridKind } from "../contract.ts";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { card, dialog, field, found, panel, section, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";
import "./proof.ts";

if (process.env.PI_ROAM_BROWSER_TESTS === "1") {
	let d: Desk;
	let h: Hands;
	let w: World;
	const start = async (options: Parameters<typeof desk>[0] = {}) => {
		d = await desk(options);
		({ h, w } = d);
	};
	const close = () => d?.close();

	const WINDOW = dialog("settings");
	const OWN = "[data-kurowire-own-words]";
	const LEAVE = dialog("leave");
	const NAMES = ["grid", "roles", "protocols", "prompt", "look"];
	const DONE = `${WINDOW} [data-kurowire-done]`;
	const plan = (name: string) => `${panel("protocols")} [data-kurowire-protocol="${name}"]`;
	/** What one does with a protocol, by the button below it. */
	const way = (name: string, what: string) =>
		`${panel("protocols")} article:has([data-kurowire-protocol="${name}"]) [data-kurowire-protocol-way="${what}"]`;
	const press = async (what: string) => {
		await h.reach(what);
		await h.click(what);
	};
	const own = () => h.js<string>(`document.querySelector("${OWN}").value`);
	const open = async (name = "grid") => {
		await h.click("[data-kurowire-settings]");
		await h.there(panel("grid"));
		if (name !== "grid") {
			await h.click(section(name));
			await h.there(panel(name));
		}
	};
	/** Closes whatever is open, whether something is written in it or not. */
	const shut = async () => {
		for (let tries = 0; tries < 6 && (await h.has("[data-kurowire-dialog]")); tries++) {
			await ((await h.has(submit("leave"))) ? h.click(submit("leave")) : h.key("Escape"));
			await h.page.browser.evaluate("new Promise((next) => setTimeout(next, 200))");
		}
	};
	const onTab = (name: string) => h.see(`document.activeElement?.matches('${section(name)}')`);
	/** That all of the window is in view and nothing in it is wider than it, with the way out in reach. */
	const fits = async (name: string) => {
		const { left, right, top, bottom } = await h.box(WINDOW);
		const [width, height] = await h.js<[number, number]>("[innerWidth, innerHeight]");
		assert.ok(left >= 0 && right <= width && top >= 0 && bottom <= height, `${name} is in view`);
		assert.ok(await h.js(`${found(WINDOW)}.scrollWidth <= ${found(WINDOW)}.clientWidth`), `${name} is no wider`);
		const out = await h.box(
			name === "roles" ? `${WINDOW} [data-kurowire-role-reading] button, ${WINDOW} form` : DONE,
		);
		assert.ok(out.left >= 0 && out.right <= width, `${name} has its way out in view`);
	};

	describe("the settings in one window", () => {
		before(() => start());
		beforeEach(shut);
		after(close);

		it("open by the gear with the guardrails first, and each section says whom it applies to", async () => {
			await open();
			assert.match(await h.words(WINDOW), /^Kurowire settings/u);
			assert.match(await h.words(panel("grid")), /^For this grid alone, whoever opens it\.\s*Guardrails/u);
			for (const [name, words] of [
				["roles", "for this project or for every project"],
				["protocols", "For every project"],
				["prompt", "For every agent on this grid"],
				["look", "Only for you, on this device"],
			] as const) {
				await h.click(section(name));
				await h.says(`${panel(name)} [data-kurowire-applies]`, words);
			}
			await h.click(DONE);
			await h.gone(WINDOW);
		});
		it("go through their sections by the arrows, and Tab goes on into the open one", async () => {
			await open();
			await onTab("grid");
			for (const [key, name] of [
				["ArrowDown", "roles"],
				["ArrowDown", "protocols"],
				["ArrowUp", "roles"],
				["ArrowUp", "grid"],
				["ArrowUp", "look"],
				["ArrowDown", "grid"],
				["ArrowRight", "roles"],
				["ArrowLeft", "grid"],
				["End", "look"],
				["Home", "grid"],
			] as const) {
				await h.key(key);
				await h.there(panel(name));
				await onTab(name);
			}
			await h.key("Tab");
			await h.see(`${found(panel("grid"))}.contains(document.activeElement)`);
		});
		it("open at the section that a menu or a key is about", async () => {
			await h.click("[data-kurowire-more]");
			await h.choose("Settings");
			await h.there(panel("grid"));
			await shut();
			await h.click("[data-kurowire-more]");
			await h.choose("Roles");
			await h.there(panel("roles"));
			assert.equal(await h.count("[data-kurowire-dialog]"), 1);
			await shut();
			await h.gridKey("b");
			await h.there(panel("protocols"));
		});
		it("keep a limit one typed, though one goes to another section or presses Escape", async () => {
			const limit = (name: string) => `${panel("grid")} [data-kurowire-limit="${name}"] input`;
			await open();
			await h.fill(limit("agents"), "7");
			await h.click(section("look"));
			await w.settled("settings", ({ maxAgents }) => maxAgents === 7);
			await h.click(section("grid"));
			await h.fill(limit("hourly"), "30");
			await h.key("Escape");
			await h.gone(WINDOW);
			await w.settled("settings", ({ hourly }) => hourly === 30);
		});
		it("show the system prompt, Kurowire's text to read and one's own to write", async () => {
			await open("prompt");
			await h.says(panel("prompt"), "The system prompt is what an agent has before it at every step");
			await h.click("[data-kurowire-text] summary");
			await h.says("[data-kurowire-text]", "You are an operator");
			assert.equal(await h.count("[data-kurowire-text] :is(textarea, input, [contenteditable])"), 0);
			await h.click("[data-kurowire-text] summary");
			await h.click(OWN);
			await h.write("Answer in German.");
			await h.click("[data-kurowire-save-words]");
			await w.settled("ownWords", (words) => words === "Answer in German.");
			await h.click("[data-kurowire-undo-words]");
			await w.settled("ownWords", (words) => words === "");
		});
		it("keep what isn't saved from section to section, and ask once for all of it before it is lost", async () => {
			await open("prompt");
			await h.click(OWN);
			await h.write("Run the tests.");
			await h.click(section("roles"));
			await h.click("[data-kurowire-make-role]");
			await h.write("Bard");
			await h.click(section("prompt"));
			assert.equal(await own(), "Run the tests.");
			for (const name of ["roles", "prompt"]) {
				await h.says(section(name), "Not saved");
			}
			await h.key("Escape");
			await h.says(LEAVE, "What you wrote in Bard and the system prompt isn't saved, and is lost.");
			await h.key("Escape");
			await h.gone(LEAVE);
			assert.equal(await own(), "Run the tests.");
			await h.click(section("roles"));
			assert.equal(await h.js(`${found(`${panel("roles")} ${field("role-name")}`)}.value`), "Bard");
			// What leads away from the settings asks too.
			await h.click(section("protocols"));
			await h.click('[data-kurowire-protocol="Build and review"]');
			await h.there(LEAVE);
			assert.equal((await w.agents()).length, 0);
			await h.click(submit("leave"));
			await w.settled("agents", (agents) => agents.length > 1);
			await h.gone(WINDOW);
			await open("prompt");
			assert.equal(await own(), "");
			const there = (await w.agents()).map(({ id }) => id);
			await w.as(({ edit }, ctx) => edit.remove({ ids: there, archive: true }, ctx));
		});
		it("ask before one's text takes the place of what somebody else wrote meanwhile", async () => {
			await open("prompt");
			await h.click(OWN);
			await h.write("Mine.");
			await w.as(({ edit }, ctx) => edit.setOwnWords({ text: "Theirs." }, ctx));
			await h.page.browser.evaluate("new Promise((next) => setTimeout(next, 400))");
			await h.click("[data-kurowire-save-words]");
			await h.says(dialog("over-words"), "Theirs.");
			await h.key("Escape");
			await h.gone(dialog("over-words"));
			assert.equal(await w.settled("ownWords"), "Theirs.");
			await h.click("[data-kurowire-save-words]");
			await h.click(submit("over-words"));
			await w.settled("ownWords", (words) => words === "Mine.");
			await w.as(({ edit }, ctx) => edit.setOwnWords({ text: "" }, ctx));
		});
		it("ask over the window before the grid is deleted, and are there after a no", async () => {
			await open();
			await h.reach("[data-kurowire-delete-grid]");
			await h.click("[data-kurowire-delete-grid]");
			await h.says(dialog("delete"), "There is no undo");
			await h.key("Escape");
			await h.gone(dialog("delete"));
			await h.there(panel("grid"));
		});
		it("don't take the focus from a question over them for good, while both are behind for a moment", async () => {
			await open();
			await h.reach("[data-kurowire-delete-grid]");
			await h.click("[data-kurowire-delete-grid]");
			await h.says(dialog("delete"), "There is no undo");
			await nap(500);
			// As it is on a slow machine while one of them comes or goes.
			await h.js(`(() => {
				const both = [document.querySelector('${WINDOW}'), document.querySelector('${dialog("delete")}')];
				const was = both.map((each) => each.getAttribute("aria-hidden"));
				for (const each of both) each.setAttribute("aria-hidden", "true");
				both[0].querySelector("button").focus();
				for (const [at, each] of both.entries()) was[at] === null ? each.removeAttribute("aria-hidden") : each.setAttribute("aria-hidden", was[at]);
			})()`);
			noErrors(h);
			await h.key("Escape");
			await h.gone(dialog("delete"));
			await h.click(DONE);
			await h.gone(WINDOW);
		});
		it("renames a protocol, a default too, and sets that back", async () => {
			await open("protocols");
			await h.says('[data-kurowire-no-own="protocols"]', "Arrange a crew on a grid");
			await press(way("Bug hunt", "rename"));
			await h.over("Moth hunt");
			// What is typed isn't lost by Escape.
			await h.key("Escape");
			await h.there(LEAVE);
			await h.key("Escape");
			await h.gone(LEAVE);
			await h.fill(field("protocol-name"), "night watch");
			await h.says(dialog("rename-protocol"), "There is a protocol named Night watch already");
			await h.fill(field("protocol-name"), "Moth hunt");
			await h.fill(field("protocol-for"), "For moths.");
			await h.click(submit("rename-protocol"));
			await h.says(plan("Moth hunt"), "For moths.");
			await press(way("Moth hunt", "reset"));
			await h.says(dialog("reset-protocol"), "What you changed in it is lost");
			await h.click(submit("reset-protocol"));
			await h.there(plan("Bug hunt"));
			assert.equal(await h.count("[data-kurowire-protocol-way=reset]"), 0);
			// Backed out of, it is called what it was: by Escape with a word on what is typed, and by Cancel.
			await press(way("Bug hunt", "rename"));
			await h.over("Moth hunt");
			await h.key("Escape");
			await h.click(submit("leave"));
			await h.gone(dialog("rename-protocol"));
			await press(way("Bug hunt", "rename"));
			assert.equal(await h.js(`${found(field("protocol-name"))}.value`), "Bug hunt");
			await h.click(text(`${dialog("rename-protocol")} button`, "Cancel"));
			await h.gone(dialog("rename-protocol"));
			await h.there(plan("Bug hunt"));
		});
		it("deletes and brings back the default protocols, and invites to save the first of one's own", async () => {
			await open("protocols");
			await press(way("Bug hunt", "delete"));
			await h.says(dialog("delete"), "No grid offers it any more, in any project");
			await h.click(submit("delete"));
			await h.gone(plan("Bug hunt"));
			await h.there("[data-kurowire-bring-defaults]");
			await h.reach("[data-kurowire-delete-defaults]");
			await h.click("[data-kurowire-delete-defaults]");
			await h.says(dialog("delete-defaults"), "Agents, cells and notes that came from one stay where they are.");
			await h.click(submit("delete-defaults"));
			await h.says('[data-kurowire-defaults="protocols"]', "The defaults are deleted.");
			await h.shot("protocols-none");
			await shut();
			// The start page has none either, and leads to where they are.
			await h.click(text("[data-kurowire-welcome] button", "No protocols to start from yet"));
			await h.click("[data-kurowire-bring-defaults]");
			await h.there(plan("Bug hunt"));
			await shut();
			await h.there("[data-kurowire-start]");
		});
		it("asks before a protocol takes the place of the one of its name", async () => {
			const ann = await w.add("Ann", ["ok"], { x: 0, y: 0 });
			await h.there(card("Ann"));
			const saves = async () => {
				await h.click("[data-kurowire-more]");
				await h.choose("Save as protocol");
				await h.write("My crew");
				await h.key("Enter");
			};
			await saves();
			await h.gone(dialog("save-protocol"));
			await saves();
			await h.says(dialog("replace-protocol"), "Every grid offers what you save now by that name");
			// After a no the name is there still, to be written over.
			await h.key("Escape");
			await h.gone(dialog("replace-protocol"));
			assert.equal(await h.js(`${found(`${dialog("save-protocol")} input`)}.value`), "My crew");
			await h.click(submit("save-protocol"));
			await h.click(submit("replace-protocol"));
			await h.gone(dialog("save-protocol"));
			await open("protocols");
			// One's own stands first, the defaults are folded.
			await h.there(plan("My crew"));
			assert.equal(await h.count("[data-kurowire-protocol]"), 1);
			await h.shot("protocols-own");
			await h.click('[data-kurowire-defaults="protocols"] [aria-expanded]');
			await h.there(plan("Bug hunt"));
			await h.click('[data-kurowire-defaults="protocols"] [aria-expanded]');
			await h.gone(plan("Bug hunt"));
			await press(way("My crew", "delete"));
			await h.click(submit("delete"));
			await h.gone(plan("My crew"));
			await w.as(({ edit }, ctx) => edit.remove({ ids: [ann], archive: true }, ctx));
		});
		it("draw a protocol with each name inside its card, in every theme", async () => {
			const names = ["W".repeat(40), "Opening night and all after it", "座席表".repeat(8), "Ideas"];
			const ids = await w.as(async ({ edit }, ctx) => {
				const made: string[] = [];
				for (const [n, name] of names.entries()) {
					made.push((await edit.addNote({ name, x: n * 500, y: 900 }, ctx)).id);
				}
				made.push((await edit.makeCell({ name: "M".repeat(30), members: [], x: 0, y: 1500 }, ctx)).id);
				await edit.saveProtocol({ name: "Long names", description: "", ids: made }, ctx);
				return made;
			});
			/** Each name in the pictures: whether it is in its card, with room at its sides, and whether all of it is seen. */
			const drawn = () =>
				h.js<{ name: string; inside: boolean; whole: boolean }[]>(`
					[...document.querySelectorAll('${panel("protocols")} [data-kurowire-sketch-name]')].map((each) => {
						const [name, card] = [each, each.closest("g").querySelector("rect")].map((one) => one.getBoundingClientRect());
						const inside = name.left > card.left + 1 && name.right < card.right - 1 && name.top > card.top && name.bottom < card.bottom;
						return { name: each.textContent, inside, whole: each.scrollWidth <= each.clientWidth };
					})`);
			await open("look");
			for (const theme of ["neon", "deep-field", "flight-plan", "pi"]) {
				await h.click(section("look"));
				await h.click(`[data-kurowire-theme-choice="${theme}"]`);
				await h.there(theme === "pi" ? "html:not([data-kurowire-theme])" : `html[data-kurowire-theme="${theme}"]`);
				await h.click(section("protocols"));
				await h.there(plan("Long names"));
				await h.click('[data-kurowire-defaults="protocols"] [aria-expanded="false"]');
				await h.there(plan("Research desk"));
				const all = await drawn();
				assert.deepEqual(
					all.filter(({ inside }) => !inside),
					[],
					theme,
				);
				const cut = all.filter(({ whole }) => !whole).map(({ name }) => name);
				assert.ok(cut.includes("W".repeat(40)), "the longest has dots");
				// Our own names are read whole.
				assert.deepEqual(
					cut.filter((name) => ![...names, "M".repeat(30)].includes(name)),
					[],
					theme,
				);
				assert.ok(all.some(({ name }) => name === "Researchers"));
				await h.shot(`protocols-names-${theme}`);
			}
			await press(way("Long names", "delete"));
			await h.click(submit("delete"));
			await h.gone(plan("Long names"));
			await w.as(({ edit }, ctx) => edit.remove({ ids, archive: true }, ctx));
		});
		it("have an icon for each section and for all one can do, with its name, the same for the same", async () => {
			await open();
			/** What is drawn beside each of `what`, with its words. */
			const drawn = (what: string) =>
				h.js<
					readonly { words: string; path: string; off: number; same: boolean }[]
				>(`[...document.querySelectorAll(${JSON.stringify(what)})]
					.filter((each) => each.checkVisibility())
					.map((each) => {
						const icon = each.querySelector("svg");
						const range = document.createRange();
						range.selectNodeContents(icon?.nextElementSibling ?? each);
						const middle = (box) => box.top + box.height / 2;
						return {
							words: each.textContent.trim() || each.getAttribute("aria-label") || "",
							path: icon?.querySelector("path")?.getAttribute("d") ?? "",
							off: icon ? Math.abs(middle(icon.getBoundingClientRect()) - middle(each.getBoundingClientRect())) : 99,
							same: icon !== null && getComputedStyle(icon).color === getComputedStyle(each).color,
						};
					})`);
			const inWindow = (what: string) => `${dialog("settings")} ${what}`;
			const sections = await drawn(inWindow('[role="tab"]'));
			assert.equal(new Set(sections.map(({ path }) => path)).size, NAMES.length);
			const seen: { words: string; path: string; off: number; same: boolean }[] = [...sections];
			for (const [name, what] of [
				["grid", "[data-kurowire-delete-grid]"],
				[
					"roles",
					":is([data-kurowire-make-role], [data-kurowire-delete-role], [data-kurowire-copy-role], [data-kurowire-save-role])",
				],
				["protocols", "[data-kurowire-protocol-way]"],
				["prompt", "[data-kurowire-save-words]"],
			] as const) {
				await h.click(section(name));
				await h.there(panel(name));
				const those = await drawn(inWindow(what));
				assert.ok(those.length > 0, name);
				seen.push(...those);
			}
			for (const { words, path, off, same } of seen) {
				assert.ok(words !== "" && path !== "", `“${words}” has no icon or no words`);
				// A letter's middle is a pixel above its line's.
				assert.ok(off < 1.5, `the icon of “${words}” is ${off} off its middle`);
				assert.ok(same, `the icon of “${words}” is in another colour`);
			}
			const does = Map.groupBy(
				seen.filter(({ words }) => /^(?:Delete|Save)/u.test(words)),
				({ words }) => words.slice(0, 4),
			);
			for (const [word, those] of does) {
				assert.equal(new Set(those.map(({ path }) => path)).size, 1, word);
			}
			await h.click(section("look"));
			assert.equal(await h.count(inWindow("[data-kurowire-done] svg")), 0);
			await h.click(DONE);
			await h.gone(WINDOW);
		});
		it("say what an icon alone does as one points at it or has the focus on it, red only then", async () => {
			await open("protocols");
			const sign = '[data-kurowire-protocol-way="delete"]';
			const tip = text("[data-kurowire-look]", "Delete…");
			const colour = () => h.js<string>(`getComputedStyle(document.querySelector('${sign}')).color`);
			const calm = await colour();
			const { width, height } = await h.box(sign);
			assert.ok(width >= 28 && height >= 28, `${width} by ${height}`);
			const from = Date.now();
			await h.hover(await h.at(sign));
			await h.there(tip);
			assert.ok(Date.now() - from < 1000);
			assert.notEqual(await colour(), calm);
			await h.hover(await h.at(section("protocols")));
			await h.gone(tip);
			await h.js(`document.querySelector('[data-kurowire-protocol-way="rename"]').focus()`);
			await h.key("Tab");
			await h.there(tip);
			assert.match(sure(await h.js<string | null>("document.activeElement.ariaLabel")), /^Delete: .+…$/u);
			await h.click(DONE);
			await h.gone(WINDOW);
		});
		it("are drawn in light, dark and neon", async () => {
			await w.add("Ann", ["ok"], { x: 0, y: 0 });
			await h.there(card("Ann"));
			await open();
			for (const theme of ["light", "dark", "neon"] as const) {
				await h.page.browser.colorScheme(theme === "light" ? "light" : "dark");
				if (theme === "neon") {
					await h.click(section("look"));
					await h.click('[data-kurowire-theme-choice="neon"]');
				}
				for (const name of NAMES) {
					await h.click(section(name));
					await h.there(panel(name));
					await fits(name);
					await h.shot(`settings-${theme}-${name}`);
				}
			}
			await h.click(section("look"));
			await h.click('[data-kurowire-theme-choice="pi"]');
			await h.page.browser.colorScheme("light");
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	/** Opens each section where there is little room, and leaves. */
	const goThrough = async (where: string) => {
		await open();
		for (const name of NAMES) {
			await h.reach(section(name));
			await h.click(section(name));
			await h.there(panel(name));
			const [list, shown] = [await h.box(`${WINDOW} [role="tablist"]`), await h.box(panel(name))];
			assert.ok(list.bottom <= shown.top, `${name} is under the list of sections`);
			await fits(name);
			await h.shot(`settings-${where}-${name}`);
		}
		await h.click(DONE);
		await h.gone(WINDOW);
	};
	describe("the settings on a phone", () => {
		before(async () => {
			await start({ phone: true });
			await w.add("Ann", []);
		});
		after(close);
		it("are a list there, and each section opens in its place", async () => {
			await h.click('[aria-label="Everything else"]');
			await h.click(`${dialog("more")} [data-kurowire-settings]`);
			for (const name of NAMES) {
				await h.click(section(name));
				await h.there(panel(name));
				const { left, right } = await h.box(WINDOW);
				assert.deepEqual([Math.round(left), Math.round(right)], [0, 390]);
				assert.ok(
					await h.js(`${found(WINDOW)}.scrollWidth <= ${found(WINDOW)}.clientWidth`),
					`${name} is no wider`,
				);
				await h.shot(`settings-phone-${name}`);
				await h.click(`${WINDOW} header button[aria-label^="Back"]`);
				await h.gone(panel(name));
			}
			await h.click("[data-kurowire-close]");
			await h.gone(WINDOW);
		});
		it("wrote no error to the page", () => noErrors(h));
	});
	describe("the settings in a low window", () => {
		before(() => start({ low: true }));
		after(close);
		it("have their sections above what is open, in a low window", () => goThrough("low"));
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("the settings of who may only look", () => {
		before(() => start({ looksOnly: true }));
		after(close);

		it("are all there to read, with nothing to press that would be refused", async () => {
			await open("grid");
			await h.says(panel("grid"), "Operators may merge sectors");
			assert.equal(
				await h.count(
					`${panel("grid")} :is([role="switch"]:not([data-disabled]), input:enabled:not([aria-hidden]))`,
				),
				0,
			);
			assert.equal(await h.count("[data-kurowire-delete-grid]"), 0);
			await h.click(section("roles"));
			assert.equal(
				await h.count("[data-kurowire-make-role], [data-kurowire-copy-role], [data-kurowire-save-role]"),
				0,
			);
			await h.click(section("protocols"));
			await h.there('[data-kurowire-protocol="Build and review"]');
			assert.equal(await h.count(`${panel("protocols")} button:not([data-kurowire-done], [aria-expanded])`), 0);
			await h.click(section("look"));
			await h.click(`${panel("look")} [data-kurowire-theme-choice="neon"]`);
			await h.there('html[data-kurowire-theme="neon"]');
			await h.click(`${panel("look")} [data-kurowire-theme-choice="pi"]`);
			await h.click(DONE);
			await h.gone(WINDOW);
		});
		it("reads what is said to every agent, and can't write it, nor once one may no longer", async () => {
			const mo = { kind: "person", person: h.page.as.person } as const;
			const client = await w.t.client(h.page.as, context);
			const says = (words: string) =>
				client.root(async (ctx) => {
					const ref = await ctx.get(GridKind.contract, { workspace: w.home, thing: w.grid });
					await withTicks(ref, "edit")?.setOwnWords({ text: words }, ctx);
					return sure(await until(sure(withTicks(ref, "read")).ownWords, (now) => now !== undefined, ctx));
				}, context);
			await w.as(({ edit }, ctx) => edit.setOwnWords({ text: "Answer in German." }, ctx));
			assert.equal(await says("Mine"), "Answer in German.");
			// The settings are open as one's right to change them goes.
			await w.share(mo, "editor");
			await open("prompt");
			await h.click("[data-kurowire-own-words]");
			await h.write(" And mine.");
			await h.there("[data-kurowire-save-words]");
			await w.share(mo, "viewer");
			await h.gone("[data-kurowire-save-words]");
			assert.equal(await h.js(`document.querySelector("[data-kurowire-own-words]").readOnly`), true);
			await h.click(DONE);
			await h.gone(WINDOW);
			assert.equal(await w.settled("ownWords"), "Answer in German.");
		});
		it("wrote no error to the page", () => noErrors(h));
	});
}
