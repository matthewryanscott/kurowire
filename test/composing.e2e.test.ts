// Words put together from several keys, as Japanese, Chinese and Korean are: the Enter that takes such a word belongs to the word,
// not to the field, and so does the Escape that drops it.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { type Desk, desk } from "./desk.ts";
import { card, composer, dialog, field, sectorRow } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

const RENAMES = "[data-kurowire-rename]";
/** What the keys of a word are said to be while it is put together. */
const OF_A_WORD = 229;

describe("a word put together from several keys", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	before(async () => {
		d = await desk();
		({ h, w } = d);
		await w.add("港", ["ok"], { x: 0, y: 0 });
		await w.add("Bob", ["ok"], { x: 480, y: 0 });
		await w.as(async ({ edit }, ctx) => {
			await edit.openSector({ name: "Side", kind: "shared" }, ctx);
			await edit.addNote({ name: "港の計画", text: "# A", x: 0, y: 620, w: 380, h: 300 }, ctx);
			await edit.addNote({ name: "Draft", text: "# B", x: 480, y: 620, w: 380, h: 300 }, ctx);
		});
		await h.there(sectorRow("Side"));
		await h.there(card("Draft"));
		await h.gridKey("0");
		await h.calm();
	});
	after(() => d?.close());
	afterEach(() => noErrors(h));

	const begin = (words: string) =>
		h.page.browser.call("Input.imeSetComposition", {
			text: words,
			selectionStart: words.length,
			selectionEnd: words.length,
		});
	/** A key as it comes while a word is put together. */
	const key = async (name: "Enter" | "Escape") => {
		const press = { key: name, code: name, windowsVirtualKeyCode: OF_A_WORD };
		await h.page.browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...press });
		await h.page.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		await nap(120);
	};
	/** Writes `words` and takes them with Enter: Chrome tells of the key first, Safari of the word. */
	const compose = async (words: string, isSafari = false) => {
		await begin(words);
		if (isSafari) {
			await h.write(words);
			await key("Enter");
		} else {
			await key("Enter");
			await h.write(words);
		}
	};
	const value = () => h.js<string>("document.activeElement.value");
	const rename = async () => {
		await h.focus('[data-kurowire-sector-menu="Side"]');
		await h.key("Enter");
		await h.choose("Rename");
		await h.there(RENAMES);
		await h.over("");
	};

	it("is taken into a name by Enter, which keeps the name only the next time", async () => {
		for (const isSafari of [false, true]) {
			await rename();
			await compose("港", isSafari);
			assert.equal(await h.count(RENAMES), 1, "the name was kept with half of it written");
			await compose("の側", isSafari);
			assert.equal(await value(), "港の側");
			await h.key("Escape");
			await h.gone(RENAMES);
			await h.there(sectorRow("Side"));
		}
	});
	it("is taken into a search by Enter, and nobody is gone to yet", async () => {
		for (const isSafari of [false, true]) {
			await h.gridKey("/");
			await h.there(dialog("find"));
			await compose("港", isSafari);
			assert.equal(await h.count(dialog("find")), 1, "it went to somebody");
			assert.equal(await value(), "港");
			await h.key("Enter");
			await h.gone(dialog("find"));
			await h.there(`${card("港")}[data-selected]`);
		}
	});
	it("is taken into the name of a group by Enter, and nothing is grouped yet", async () => {
		for (const isSafari of [false, true]) {
			await h.focus(`${card("Draft")} [data-kurowire-menu]`);
			await h.key("Enter");
			await h.choose("Add to a group");
			await h.there(dialog("group-with"));
			await nap(150);
			await compose("港の", isSafari);
			assert.equal(await h.count(dialog("group-with")), 1, "it was grouped");
			assert.equal((await w.settled("groups")).length, 0);
			await h.key("Escape");
			await h.gone(dialog("group-with"));
		}
	});
	it("is dropped by Escape, and the name goes on being written", async () => {
		await rename();
		await begin("港");
		await key("Escape");
		await begin("");
		assert.equal(await h.count(RENAMES), 1, "the field closed");
		await h.key("Escape");
		await h.gone(RENAMES);
	});
	it("is taken into a role by Enter", async () => {
		await h.menuAt(await h.at(`${card("Bob")} header strong`));
		await h.choose("Edit role and name");
		await h.there(field("role"));
		await h.click(field("role"));
		await h.over("");
		// As far as it goes it would do for a role there is.
		await begin("Buil");
		await key("Enter");
		assert.equal(await value(), "Buil", "a role was taken with half of its name written");
		await h.write("建築家");
		assert.equal(await value(), "建築家");
		await h.key("Escape");
		await h.key("Escape");
	});
	it("doesn't break off as the agent one writes to begins to ask", async () => {
		const asks = [
			call("bash", { command: "sleep 4" }),
			call("ask_person", { about: "Colours", questions: [{ question: "Which one?" }] }),
			"Asked.",
		];
		const cy = await w.add("Cy", asks, { x: 960, y: 0 });
		await w.tell(cy, "Go");
		await h.click(composer("Cy"));
		await begin("港の");
		await w.settled("questions", (all) => all.length === 1);
		await nap(1500);
		await h.write("港の船");
		await h.see(`document.querySelector(${JSON.stringify(card("Cy"))})?.textContent.includes("港の船")`);
	});
});
