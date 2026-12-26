// What an operator does with the grid while a person looks at it: what it arranged is theirs to take back, and what it shows
// them never takes them from what they do. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { addressOf, type Desk, desk } from "./desk.ts";
import { CELL, card, composer, head, STAGE, sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";
import { named } from "./lists.ts";
import { STEPS, stepsIn } from "./steps.ts";

const TOAST = "[data-kurowire-toast]";
interface Shown {
	readonly person: string;
	readonly moved: boolean;
	readonly why: string;
}

describe("an operator beside a person", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let boss: SessionId;
	/** How the operator is asked to go on, where a person does that. */
	let ask: (() => Promise<void>) | undefined;
	const steps = stepsIn(() => ({ ...w, tell: (id, words) => ask?.().then(() => null as never) ?? w.tell(id, words) }));
	const runs = async <T>(body: string, by?: () => Promise<void>) => {
		ask = by;
		return steps.runs<T>(boss, body);
	};
	/** Where the cards `names` stand. */
	const spots = async (...names: string[]) => {
		const all = await w.agents();
		return names.map((name) => [named(all, name).x, named(all, name).y]);
	};
	const at = (...wanted: number[][]) =>
		w.settled("agents", (all) =>
			["Ann", "Bob"].every(
				(name, n) => named(all, name).x === wanted[n]?.[0] && named(all, name).y === wanted[n]?.[1],
			),
		);
	/** Waits until the grid says `words`. */
	const says = (words: string) => h.there(text(TOAST, words));
	/** The person's hands rest on the operator's card: they wait for it. */
	const wait = async () => {
		await h.click(head("Boss"));
		await nap(1300);
	};

	before(async () => {
		d = await desk({ dark: process.env.KUROWIRE_DARK === "1" });
		({ h, w } = d);
		boss = await w.add("Boss", STEPS, { role: "Operator", operator: true, x: 0, y: 0 });
		await w.add("Ann", ["ok"], { x: 520, y: 0 });
		await w.add("Bob", ["ok"], { x: 1040, y: 0 });
		const { id } = await w.as(({ edit }, ctx) => edit.openSector({ name: "Side", kind: "shared" }, ctx));
		await w.as(async ({ edit }, ctx) => {
			await edit.addAgent({ name: "Cy", sector: id, x: 4000, y: 4000 }, ctx);
			const { id: dee } = await edit.addAgent({ name: "Dee", sector: id }, ctx);
			await edit.makeCell({ name: "Web", members: [dee], x: 4600, y: 4000 }, ctx);
		});
		await h.thereAre(3, "[data-kurowire-card]");
		if (process.env.KUROWIRE_NEON === "1") {
			await h.gridKey("N", { shift: true });
		}
		await h.fit();
	});
	after(() => d?.close());

	it("says that it arranged something, which one takes back and does again as one's own", async () => {
		const was = await spots("Ann", "Bob");
		await runs(
			`await grid.place({ items: [{ name: "Ann", at: { beside: "Boss", side: "below" } }] }); await grid.place({ items: [{ name: "Bob", at: { beside: "Ann" } }] });`,
		);
		await says("Boss arranged");
		await h.shot("operator-arranged");
		const put = await spots("Ann", "Bob");
		assert.deepEqual(put, [
			[0, 580],
			[520, 580],
		]);
		// Both at one go: one step.
		await h.gridKey("z", { meta: true });
		await at(...was);
		await says("Undone: Boss's arrangement");
		await h.gridKey("z", { meta: true, shift: true });
		await at(...put);
		await h.gridKey("z", { meta: true });
		await at(...was);
	});
	it("says so of what it arranged while nobody looked, once somebody does", async () => {
		const was = await spots("Ann", "Bob");
		await h.page.open("/");
		await h.gone(STAGE);
		await runs(`await grid.line_up({ names: ["Ann", "Bob"], as: "column", x: 3000, y: 200 });`);
		await h.page.open(addressOf(w));
		await says("Boss arranged cards in Core");
		await h.click(text(`${TOAST} button`, "Undo"));
		await at(...was);
		await h.page.open(addressOf(w));
		await h.there(card("Ann"));
		await nap(500);
		assert.equal(await h.has(text(TOAST, "Boss arranged")), false, "it says so again");
	});
	it("knows what one sees, and shows something else in another sector, and one goes back", async () => {
		await h.fit();
		await wait();
		const was = await h.view();
		const [seen] =
			await runs<{ person: string; sector: string; zoom: number; sees: string[] }[]>("return grid.views();");
		assert.deepEqual([seen?.sector, seen?.sees], ["Core", ["Boss", "Ann", "Bob"]]);
		assert.ok(seen !== undefined && seen.person !== "");
		assert.ok(Math.abs(Number(/scale\((?<zoom>[^)]+)/u.exec(was)?.groups?.zoom) - seen.zoom) < 0.001);
		const shown = await runs<Shown[]>(`return grid.show({ names: ["Cy"] });`);
		assert.deepEqual(
			shown.map(({ moved, why }) => [moved, why]),
			[[true, ""]],
		);
		await h.there(`${sectorRow("Side")}[aria-current="true"]`);
		await says("Boss moved your view to Cy");
		await nap(400);
		const [cy, stage] = [await h.box(card("Cy")), await h.box(STAGE)];
		assert.ok(cy.left > stage.left && cy.right < stage.right && cy.top > stage.top && cy.bottom < stage.bottom);
		await h.shot("operator-moved");
		// Moved on before one touched anything, one still goes back to where one was.
		await runs(`return grid.show({ sector: "Core", x: 0, y: 0, zoom: 1.5 });`);
		await h.there(card("Boss"));
		await h.see(`document.querySelector("[data-kurowire-zoom]").dataset.kurowireZoom === "150"`);
		assert.equal(await h.count(TOAST), 1, "each says it anew");
		await h.click(text(`${TOAST} button`, "Back"));
		await nap(600);
		assert.equal(await h.view(), was);
	});
	it("shows a whole sector, and one of a cell where that is", async () => {
		await h.fit();
		await wait();
		await runs(`return grid.show({ sector: "Side" });`);
		await says("Boss moved your view to Side");
		await runs(`return grid.show({ names: ["Dee"], zoom: 1 });`);
		await says("Boss moved your view to Web");
		await nap(400);
		const [web, stage] = [await h.box(CELL), await h.box(STAGE)];
		assert.ok(Math.abs((web.left + web.right - stage.left - stage.right) / 2) < 5, "it isn't in the middle");
		await h.gridKey("B", { shift: true });
		await h.there(`${sectorRow("Core")}[aria-current="true"]`);
	});
	it("only offers it to somebody who writes, whose words and caret stay", async () => {
		await h.fit();
		await h.click(composer("Bob"));
		await h.write("Half a th");
		const was = await h.view();
		const [shown] = await runs<Shown[]>(`return grid.show({ names: ["Ann"], zoom: 1.2 });`);
		assert.deepEqual([shown?.moved, shown?.why], [false, "They are writing. It was offered to them."]);
		assert.equal(await h.view(), was);
		await says("Boss wants to show you Ann");
		await h.shot("operator-offers");
		await h.write("ought");
		assert.match(await h.words(composer("Bob")), /Half a thought/u);
		await h.click(text(`${TOAST} button`, "Show"));
		await h.see(`document.querySelector("[data-kurowire-zoom]").dataset.kurowireZoom === "120"`);
		await h.gridKey("B", { shift: true });
		await nap(600);
		assert.equal(await h.view(), was);
		await h.click(composer("Bob"));
		await h.key("a", { meta: true });
		await h.key("Backspace");
	});
	it("only offers it to somebody who has just done something else, or has a dialog open", async () => {
		await h.click(head("Bob"));
		const [reads] = await runs<Shown[]>(`return grid.show({ names: ["Ann"], zoom: 1.2 });`);
		assert.equal(reads?.moved, false);
		await h.gridKey("n");
		await h.there("[data-kurowire-dialog]");
		const [opened] = await runs<Shown[]>(`return grid.show({ names: ["Ann"], zoom: 1.2 });`);
		assert.equal(opened?.moved, false);
		await h.key("Escape");
		await h.gone("[data-kurowire-dialog]");
	});
	it("moves the view of who asked it to, in its own card, without taking the caret", async () => {
		await h.fit();
		const [shown] = await runs<Shown[]>(
			`await tools.bash({ command: "sleep 2" }); return grid.show({ names: ["Ann", "Bob"] });`,
			async () => {
				await h.click(composer("Boss"));
				await h.write("Show me Ann and Bob");
				await h.key("Enter");
				await nap(300);
			},
		);
		assert.deepEqual([shown?.moved, shown?.why], [true, ""]);
		await says("Boss moved your view to 2 cards");
		assert.equal(
			await h.js(`document.activeElement.closest("[data-kurowire-card]")?.dataset.kurowireName ?? "Boss"`),
			"Boss",
		);
	});
	it("wrote no error to the page", () => noErrors(h));
});
