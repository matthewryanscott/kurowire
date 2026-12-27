// What runs without its agent, wherever one looks: on its card open, collapsed and from afar, in a cell, in the list of
// sectors, at the top right and in Pi's sidebar. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium>
import assert from "node:assert/strict";
import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { addressOf, type Desk, desk } from "./desk.ts";
import { card, collapsed, dialog, head, member, sectorRow, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { call, type World } from "./kit.ts";

const SHOTS = process.env.KUROWIRE_RUN_SHOTS;
const line = (name: string) => `${card(name)} [data-kurowire-run]`;
const PROOF = "nohup /bin/bash ./release-proof.sh all >proof.log 2>&1 &";
const SCRIPT = `echo "17 of 29 done"\nsleep 300\n`;

describe("what runs without its agent", { skip: BROWSER_SKIP }, () => {
	let d: Desk;
	let h: Hands;
	let w: World;
	let ann: SessionId;
	const shot = async (name: string) => {
		if (SHOTS !== undefined) {
			await mkdir(SHOTS, { recursive: true });
			await h.page.browser.screenshot(join(SHOTS, `${name}.png`));
		}
	};
	const runs = () => w.settled("runs");
	before(async () => {
		d = await desk({ dark: process.env.KUROWIRE_DARK === "1" });
		({ h, w } = d);
		if (process.env.KUROWIRE_NEON === "1") {
			await h.js(`localStorage.setItem("pasevin.kurowire.neon", "on"), location.reload()`);
			await h.there("html[data-kurowire-neon]");
		}
	});
	after(async () => {
		const ids = (await runs()).filter(({ state }) => state === "running").map(({ id }) => id);
		if (ids.length > 0) {
			await w.as(({ edit }, ctx) => edit.stopRuns({ ids }, ctx));
		}
		await d?.close();
	});

	it("stands on the card once its agent is at rest, with its name, a clock and its last line", async () => {
		ann = await w.add(
			"Ann",
			[
				call("write", { path: "release-proof.sh", content: SCRIPT }),
				call("bash", { command: PROOF }),
				"The proof runs.",
			],
			{ x: 0, y: 0, role: "Operator", operator: true },
		);
		await w.tell(ann, "Prove the release");
		await w.heard(ann, /The proof runs/u);
		await h.there(line("Ann"));
		await h.says(line("Ann"), "release-proof.sh all");
		await h.says(line("Ann"), "17 of 29 done");
		await shot("card");
	});

	it("is counted at the top right and in the sidebar, and the list of sectors never says nobody is at work", async () => {
		await h.says("[data-kurowire-behind]", "1 in the background");
		await h.says(sectorRow("Core"), "release-proof.sh all runs");
		await h.there("[data-kurowire-behind-mark]");
		assert.ok(!(await h.words(sectorRow("Core"))).includes("Nobody at work"));
	});

	it("marks its agent's own row in the sidebar, and opens by a press on the card", async () => {
		await h.click('[data-kurowire-folder="Kurowire"]');
		await h.there('[data-kurowire-behind-mark="1"][aria-label="1 in the background"]');
		await h.thereAre(2, "[data-kurowire-behind-mark]");
		await h.click('[data-kurowire-folder="Kurowire"]');
		await h.click(line("Ann"));
		await h.says(dialog("runs"), "release-proof.sh all");
		await h.key("Escape");
		await h.gone(dialog("runs"));
		await h.twice(line("Ann"));
		await h.gone("[data-kurowire-large]");
		await h.key("Escape");
		await h.gone(dialog("runs"));
	});

	it("is there collapsed, from afar and after a reload", async () => {
		await h.click(`${card("Ann")} [data-kurowire-collapse]`);
		await h.there(collapsed("Ann"));
		await h.says(line("Ann"), "release-proof.sh all");
		await shot("collapsed");
		await h.fit();
		await h.click(`${card("Ann")} [data-kurowire-collapse]`);
		await h.gone(collapsed("Ann"));
		await h.page.open(addressOf(w));
		await h.says(line("Ann"), "release-proof.sh all");
		for (let step = 0; step < 5; step++) {
			await h.gridKey("-");
		}
		await h.there(`${card("Ann")}[data-far]`);
		await h.says(line("Ann"), "release-proof.sh all");
		await shot("far");
		await h.fit();
	});

	it("is there in a cell's row", async () => {
		const bob = await w.add("Bob", [call("bash", { command: "nohup sleep 301 >/dev/null 2>&1 &" }), "Running."], {
			x: 700,
			y: 0,
		});
		await w.add("Cyn", ["Hm."], { x: 700, y: 500 });
		await w.tell(bob, "Go");
		await w.heard(bob, /Running\./u);
		const all = await w.agents();
		await w.as(({ edit }, ctx) =>
			edit.makeCell({ name: "Build", members: all.filter(({ name }) => name !== "Ann").map(({ id }) => id) }, ctx),
		);
		await h.there(`${member("Bob")} [data-kurowire-run]`);
		await h.says("[data-kurowire-behind]", "2 in the background");
		await h.says(sectorRow("Core"), "2 run in the background");
		await h.fit();
		await shot("cell-and-sectors");
	});

	it("opens whole by a press, isn't counted once one says so, and stops only after a question", async () => {
		await h.click("[data-kurowire-behind]");
		await h.says(dialog("runs"), "release-proof.sh");
		await h.says(`${dialog("runs")} [data-kurowire-run-output]`, "17 of 29 done");
		await shot("dialog");
		// It goes on as one looks.
		await appendFile(join(w.folder, "proof.log"), "18 of 29 done\n");
		await h.says(`${dialog("runs")} [data-kurowire-run-output]`, "18 of 29 done");
		const proof = '[data-kurowire-run-row="release-proof.sh all"]';
		await h.click(text(`${proof} button`, "release-proof.sh"));
		await h.gone(`${proof} [data-kurowire-run-output]`);
		await h.click(text(`${proof} button`, "Stop…"));
		await h.click(text(`${proof} button`, "Cancel"));
		await h.gone("[data-kurowire-stop-run]");
		const row = '[data-kurowire-run-row="sleep 301"]';
		await h.click(text(`${row} button`, "Don't count it"));
		await h.says("[data-kurowire-behind]", "1 in the background");
		await h.click(text('[data-kurowire-run-row="release-proof.sh all"] button', "Stop…"));
		assert.equal((await runs()).filter(({ state }) => state === "running").length, 2);
		await shot("stop");
		await h.click("[data-kurowire-stop-run]");
		await w.settled("runs", (all) => all.some(({ state }) => state === "stopped"));
		await h.there('[data-kurowire-behind="0"]');
		await h.key("Escape");
		await h.says(line("Ann"), "stopped");
	});

	it("ends by the kill switch while no agent works", async () => {
		await h.click("[data-kurowire-behind]");
		await h.click(text('[data-kurowire-run-row="sleep 301"] button', "Count it again"));
		await h.key("Escape");
		await h.gone(dialog("runs"));
		await h.gone("[data-kurowire-working]");
		await h.click("[data-kurowire-kill]");
		await h.says("[data-kurowire-run-ends]", "sleep 301 runs in the background and ends too.");
		await h.click(text("button", "Kill switch"));
		await w.settled("runs", (all) => all.every(({ state }) => state !== "running"));
		await h.gone("[data-kurowire-kill]");
		await h.gone("[data-kurowire-behind]");
	});

	it("says what an agent at work does this minute, and how long once that is long", async () => {
		const eve = await w.add("Eve", [call("bash", { command: "sleep 45" }), "Slept."], { x: 700, y: 700 });
		await w.tell(eve, "Sleep");
		await h.fit();
		await h.click(`${card("Eve")} [data-kurowire-collapse]`);
		const step = `${collapsed("Eve")} [data-kurowire-step]`;
		await h.says(step, "$ sleep 45");
		assert.equal(await h.words(`${step} [data-kurowire-step-time]`), "");
		// Two minutes later.
		await h.js("(() => { const now = Date.now; Date.now = () => now() + 120_000; })()");
		await h.says(`${step} [data-kurowire-step-time]`, "2m");
		await shot("step");
		await w.as(({ edit }, ctx) => edit.stop({ ids: [eve] }, ctx));
		await h.gone(step);
	});

	it("says as an agent is removed what of it goes on, and ends that too if one wants", async () => {
		const dee = await w.add("Dee", [call("bash", { command: "nohup sleep 302 >/dev/null 2>&1 &" }), "Running."], {
			x: 0,
			y: 700,
		});
		await w.tell(dee, "Go");
		await h.there(line("Dee"));
		await h.fit();
		await h.menuOn(head("Dee"));
		await h.choose("Remove");
		await h.says(dialog("remove"), "sleep 302 runs in the background, and goes on.");
		await h.click(`${dialog("remove")} [data-kurowire-toggle="runs"]`);
		await h.says(dialog("remove"), "ends too");
		await h.agree("remove");
		await w.settled("runs", (all) => all.some(({ session, state }) => session === dee && state === "stopped"));
		noErrors(h);
	});
});
