// A person answers what agents ask: on the card, by the keys, in an agent opened large, in a cell, in its session on a
// phone and in Pi's Inbox. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type SessionId, until } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { Asking } from "../questions/asking-contract.ts";
import type { Matter } from "../questions/kept.ts";
import { sure } from "../sure.ts";
import { addressOf, type Desk, desk } from "./desk.ts";
import { card, head, LARGE, READER, sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

const ROLES: Matter = {
	about: "Roles",
	questions: [
		{
			question: "Where does a new role start?",
			because: "It can be moved later, either way.",
			choices: ["In this project", "In all projects"],
			suggested: ["In this project"],
		},
		{ question: "Which of these go in?", choices: ["Notes", "Cells", "Rings"], several: true, suggested: ["Cells"] },
		{ question: "What is it called?" },
	],
};
const RINGS: Matter = {
	about: "Rings",
	look: [
		{ name: "Two rings", at: "https://example.com/rings" },
		{ name: "The notes", at: "a.txt" },
	],
	questions: [{ question: "Is the right one smoother?", choices: ["New is good", "Still choppy"], suggested: [] }],
};
const NOTHING = { picks: [], words: "" };
const ask = (matter: Matter) => call("ask_person", matter as never);
const form = (name: string, within = card(name)) => `${within} [data-kurowire-questions]`;
const choice = (name: string, words: string) => `${form(name)} [data-kurowire-choice="${words}"]`;
const button = (name: string, which: string) => `${form(name)} [data-kurowire-${which}]`;
/** What is picked and written in the form `of`. */
const filled = (of: string) => `(() => {
	const form = document.querySelector(${JSON.stringify(of)});
	return form && [
		...[...form.querySelectorAll(":checked")].map((one) => one.closest("label").dataset.kurowireChoice),
		...[...form.querySelectorAll("textarea")].map((one) => one.value).filter((words) => words !== ""),
	].join(" | ");
})()`;

describe("questions of agents", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	const start = async (how: Parameters<typeof desk>[0] = {}) => {
		d = await desk(how);
		({ h, w } = d);
	};
	const close = () => d?.close();
	/** An agent called `name` that asks `matter` and then answers `then`. */
	const asker = async (name: string, matter: Matter, ...then: string[]) => {
		const x = (await w.agents()).length * 520;
		const id = await w.add(name, [ask(matter), "I've asked.", ...then], { x, y: 0 });
		await w.tell(id, "Go");
		await w.heard(id, /I've asked/u);
		return id;
	};
	const reads = async (what: string, words: string) => {
		for (let tries = 0; tries < 50 && (await h.js(filled(what))) !== words; tries++) {
			await nap(100);
		}
		assert.equal(await h.js(filled(what)), words);
	};

	describe("on their cards", () => {
		let ann: SessionId;
		before(async () => {
			await start();
			ann = await asker("Ann", ROLES, "Two of three.", "All there.");
		});
		after(close);

		it("show at once that one waits: its card, the count at the top, its sector and Pi's sidebar", async () => {
			await h.there(`${card("Ann")}[data-tone="needs"]`);
			await h.there(`${card("Ann")} [data-kurowire-pill="Needs you"]`);
			await h.there(`${card("Ann")} [data-kurowire-mood="calls"]`);
			await h.there(text("[data-kurowire-next]", "1 for you"));
			await h.there(`${sectorRow("Core")} b[data-tone="needs"]`);
			await h.there("[data-kurowire-folder-status=needs]");
			await h.click("[data-kurowire-folder]");
			await h.there(`[data-kurowire-folder-item="${ann}"] [data-kurowire-needs]`);
			assert.equal(await h.js(`document.querySelectorAll(${JSON.stringify(form("Ann"))}).length`), 1, "asked twice");
		});

		it("are answered by a press, some of them now, and keep the rest", async () => {
			await h.click(choice("Ann", "In all projects"));
			await h.click(choice("Ann", "Notes"));
			await h.click(choice("Ann", "Rings"));
			await reads(form("Ann"), "In all projects | Notes | Rings");
			// A picked one is let go by another press.
			await h.click(choice("Ann", "In all projects"));
			await reads(form("Ann"), "Notes | Rings");
			await h.click(button("Ann", "suggested"));
			await reads(form("Ann"), "In this project | Notes | Rings");
			await h.there(text(button("Ann", "send"), "Send 2 of 3"));
			await h.click(button("Ann", "send"));
			await w.heard(ann, /new role start\? In this project\n2\. Which of these go in\? Notes, Rings\nNot answered/u);
			await h.there(text(`${card("Ann")} [data-kurowire-dock] header`, "Roles1 left of 3"));
			await h.there(text(`${card("Ann")} p`, "Two of three."));
		});

		it("take one's own words, and nothing where there is nothing said", async () => {
			await h.click(button("Ann", "send"));
			await h.there(text(`${form("Ann")} output`, "Pick something, or write"));
			await h.click(`${form("Ann")} textarea`);
			await h.write("Nemo");
			await h.key("Enter");
			await h.there(`${button("Ann", "send")}:focus`);
			await h.key("Enter");
			await w.heard(ann, /What is it called\? “Nemo”/u);
			await h.gone(`${card("Ann")} [data-kurowire-dock]`);
			await h.gone(`${card("Ann")}[data-tone="needs"]`);
			await h.gone(`${sectorRow("Core")} b[data-tone="needs"]`);
			await h.gone("[data-kurowire-needs]");
		});

		it("are answered by the keys alone: to it with a full stop, numbers, Enter, letters, and sent", async () => {
			const bob = await asker("Bob", ROLES, "Thanks.");
			await h.gridKey(".");
			await h.there(`${form("Bob")} [data-question="0"] input:focus`);
			for (const key of ["2", "Enter", "1", "3", "Enter"]) {
				await h.key(key);
			}
			await h.write("Dory");
			await reads(form("Bob"), "In all projects | Notes | Rings | Dory");
			// None of it did anything on the grid.
			await h.gone("[data-kurowire-dialog]");
			await h.key("Enter", { meta: true });
			await w.heard(bob, /In all projects\n[\s\S]*Notes, Rings\n[\s\S]*“Dory”/u);
		});

		it("begin one's own words with a letter, and give the keys back with Escape", async () => {
			const cy = await asker("Cy", ROLES, "Thanks.");
			await h.gridKey(".");
			await h.there(`${form("Cy")} [data-question="0"] input:focus`);
			await h.key("n");
			await h.write("either");
			await reads(form("Cy"), "neither");
			await h.key("Escape");
			await h.gridKey("n");
			await h.there("[data-kurowire-dialog=note]");
			await h.key("Escape");
			await h.gone("[data-kurowire-dialog]");
			await h.click(button("Cy", "skip"));
			await w.heard(cy, /neither a yes nor a no/u);
		});

		it("have what to look at first, and one that goes on meanwhile stands there in a line", async () => {
			await asker("Dee", { ...RINGS, meanwhile: "measures it" });
			await h.there(`${card("Dee")} [data-kurowire-dock]`);
			await h.gone(form("Dee"));
			await h.gone(`${card("Dee")}[data-tone="needs"]`);
			await h.fit();
			await h.click(`${card("Dee")} [aria-label="Open Rings"]`);
			await h.there(`${form("Dee")} a[href="https://example.com/rings"]`);
			assert.match(await h.js(`document.querySelector(${JSON.stringify(form("Dee"))}).innerText`), /measures it/u);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("half answered, and elsewhere", () => {
		let ann: SessionId;
		before(async () => {
			await start();
			ann = await asker("Ann", ROLES, "Thanks.");
		});
		after(close);

		it("keep what one filled in through a reload, and show what one does in another window", async () => {
			await h.click(choice("Ann", "In all projects"));
			await h.reach(`${form("Ann")} [data-question="2"] textarea`);
			await h.click(`${form("Ann")} [data-question="2"] textarea`);
			await h.write("Nemo");
			await reads(form("Ann"), "In all projects | Nemo");
			await nap(700);
			await h.page.open(addressOf(w));
			await reads(form("Ann"), "In all projects | Nemo");
			// As another window of the same person does.
			await w.link.root(async (ctx) => {
				const held = await ctx.get(Asking, { session: ann });
				const [asked] = await until(held.open, (all) => all.length > 0, ctx);
				const each = [{ picks: ["In this project"], words: "" }, NOTHING, { picks: [], words: "Dory" }];
				await held.keep({ id: sure(asked).id, reply: { each, all: "" } }, ctx);
			}, context);
			await reads(form("Ann"), "In this project | Dory");
		});

		it("are answered in the agent opened large, as in its session", async () => {
			await h.twice(head("Ann"));
			await reads(form("Ann", LARGE), "In this project | Dory");
			await h.click(`${form("Ann", LARGE)} [data-kurowire-choice="Cells"]`);
			await h.click(`${form("Ann", LARGE)} [data-kurowire-send]`);
			await w.heard(ann, /Which of these go in\? Cells\n3\. What is it called\? “Dory”/u);
			await h.gone(form("Ann", LARGE));
			await h.key("Escape");
			await h.gone(LARGE);
		});

		it("are answered beside the rows of a cell", async () => {
			const eve = await asker("Eve", RINGS, "Thanks.");
			await w.as(({ edit }, ctx) => edit.makeCell({ name: "Two", members: [ann, eve] }, ctx));
			await h.gridKey(".");
			await h.there(`${READER} [data-kurowire-questions] input:focus`);
			await h.key("2");
			await h.key("Enter");
			await w.heard(eve, /smoother\? Still choppy/u);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("in its session and in Pi's Inbox, on a phone", () => {
		let ann: SessionId;
		before(async () => {
			await start({ phone: true });
			ann = await asker("Ann", RINGS, "Thanks.");
		});
		after(close);

		it("fit, and are answered there", async () => {
			await h.page.open(targetPath([w.pi, w.home, ann as never], { kind: "workspace", workspace: ann as never }));
			await h.there("[data-kurowire-questions]");
			const [left, right] = await h.js<[number, number]>(
				`(() => { const { left, right } = document.querySelector("[data-kurowire-questions]").getBoundingClientRect(); return [left, right]; })()`,
			);
			assert.ok(left >= 0 && right <= 390, `from ${left} to ${right}`);
			await h.click('[data-kurowire-choice="New is good"]');
			await h.page.open(`${addressOf(w)}/-/~inbox?app=pi.coding.app`);
			await h.click(text("[data-coding-inbox-row]", "Is the right one smoother?"));
			await reads("[data-coding-inbox-detail] [data-kurowire-questions]", "New is good");
			await h.click("[data-coding-inbox-detail] [data-kurowire-send]");
			await w.heard(ann, /smoother\? New is good/u);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("for one who only looks", () => {
		before(async () => {
			await start({ looksOnly: true });
			await asker("Ann", ROLES);
		});
		after(close);

		it("say that one waits and for whom, and have nothing to press", async () => {
			await h.there(`${card("Ann")}[data-tone="needs"]`);
			await h.there(text(`${card("Ann")} [data-kurowire-dock] p`, "Whoever may write to this agent"));
			await h.gone(form("Ann"));
		});
		it("wrote no error to the page", () => noErrors(h));
	});
});
