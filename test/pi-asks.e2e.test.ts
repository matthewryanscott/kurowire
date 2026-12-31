// What an agent asks by Pi's own way, for an answer or for a right: read on its card while it is at rest, and answered right
// there, at a desk and on a phone. Runs with the browser tests: PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> npm test.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { agentTool, BACKGROUND_CONTEXT as context, type SessionId, Workspace } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { EndStore } from "../ends/store.ts";
import { sure } from "../sure.ts";
import { addressOf, type Desk, desk } from "./desk.ts";
import { card, composer, found, STAGE, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import { script, type World } from "./kit.ts";

/** Has an agent ask by Pi's own tool `name`. */
const asks = (name: string, input: object) =>
	script(`return tools.${agentTool(Workspace.name, name)}(${JSON.stringify(input)});`);

/** The page one is on, on a phone. */
const HERE = "[data-kurowire-page]:not([inert])";

for (const phone of [false, true]) {
	describe(`what is asked by Pi's own way, ${phone ? "on a phone" : "at a desk"}`, { skip: BROWSER_SKIP }, () => {
		let d: Desk;
		let h: Hands;
		let w: World;
		const ids = new Map<string, SessionId>();
		const running = async () => Object.keys(await w.t.workers(context)).length;
		/** The card of `name` as it is while its agent is at rest; on a phone what is inside. */
		const still = (name: string) => `${phone ? HERE : card(name)} [data-way="still"]:not([data-behind])`;
		const button = (name: string, words: string) => text(`${still(name)} button`, words);
		const press = async (what: string) => (phone ? h.tap(await h.at(what)) : h.click(what));
		/** Where it says how agent `name` does: in the head of its card, or in the bar of a phone. */
		const state = (name: string) => (phone ? '[data-kurowire-bar] [data-place="0"]' : `${card(name)} header`);
		const needsNobody = (name: string) => h.see(`!${found(state(name))}.textContent.includes("Needs you")`);
		/** Goes to agent `name`: on a phone that is a step inside. */
		const goTo = async (name: string) => {
			if (!phone) {
				return;
			}
			if (await h.js<boolean>(`document.querySelector('${HERE}') !== null`)) {
				await h.tap(await h.at("[data-kurowire-bar] [data-kurowire-back]"));
				await h.gone("[data-kurowire-page]");
			}
			await h.tap(await h.at(`${STAGE} ${card(name)}`));
		};
		/** What agent `name` was told of it, once it has said `words`, its answer to that. */
		const toldTo = async (name: string, words: RegExp) => {
			const id = ids.get(name) as SessionId;
			await w.heard(id, words);
			return w.entriesIn(id);
		};
		before(async () => {
			d = await desk({ phone, idleMs: 1200 });
			({ h, w } = d);
			const right = asks("ask_elevation", { workspace: w.home, why: "To tidy up." });
			const all = {
				Fay: asks("ask", { question: "What is it called?" }),
				Gus: asks("ask", { question: "Which of the two?", choices: ["Red", "Blue"] }),
				Hal: right,
				Ira: right,
			};
			// Two and two: a phone's map has room for all of them so.
			for (const [at, [name, asked]] of Object.entries(all).entries()) {
				const id = await w.add(name, [asked, "I've asked.", "So be it."], {
					x: (at % 2) * 520,
					y: at < 2 ? 0 : 640,
				});
				ids.set(name, id);
				await w.tell(id, "Go");
				await w.heard(id, /I've asked/u);
			}
			await h.page.browser.call("Page.navigate", { url: "about:blank" });
			for (let tries = 0; (await running()) > 0; tries++) {
				assert.ok(tries < 100, "nobody is left alone");
				await nap(200);
			}
			// Pi may write a question down only once the agent was done, and its end was said without it by then.
			await w.asServer(async (ctx) => {
				const session = ids.get("Ira") as SessionId;
				const { ends, put } = await ctx.get(EndStore, {});
				const { end } = sure((await ends.of.page({ session }, 1, ctx)).items[0]);
				await put({ session, end: { ...end, rows: end.rows.filter(({ kind }) => kind !== "request") } }, ctx);
			});
			await h.page.open(addressOf(w));
			await h.there(STAGE);
			if (!phone) {
				await h.fit();
			}
		});
		after(() => d?.close());

		it("can be read there, with what to answer it by, and nobody is started for a look", async () => {
			await goTo("Fay");
			await h.says(still("Fay"), "What is it called?");
			await h.there(`${still("Fay")} form textarea`);
			await h.there(button("Fay", "Decline"));
			await h.there(button("Fay", "Submit"));
			await h.says(state("Fay"), "Needs you");
			await goTo("Hal");
			await h.says(still("Hal"), "Admin for an agent");
			await h.says(still("Hal"), "To tidy up.");
			await h.there(button("Hal", "Decline"));
			await h.there(button("Hal", "Review"));
			await h.says(state("Hal"), "Needs you");
			// As long as it takes to start somebody, and more.
			await nap(2000);
			assert.equal(await running(), 0, "a look started somebody");
		});
		it("can be read there, too, where the agent was done before Pi wrote it down", async () => {
			await goTo("Ira");
			await h.says(still("Ira"), "Admin for an agent");
			await h.there(button("Ira", "Decline"));
			assert.equal(await running(), 0, "a look started somebody");
		});
		// A phone lets go of a card as one leaves it.
		it("keeps what one has begun to answer as one zooms out, and as one writes to the agent", {
			skip: phone,
		}, async () => {
			const field = `${still("Fay")} form textarea`;
			const stands = () => h.js<string>(`document.querySelector(${JSON.stringify(field)})?.value ?? "no field"`);
			await press(field);
			await h.write("Captain ");
			for (const level of ["glance", "name", "mark"] as const) {
				await h.away(card("Fay"), level);
			}
			await h.fit();
			await h.there(field);
			assert.equal(await stands(), "Captain ");
			// From afar what it asks is a button: it comes near, with the keys on Pi's form.
			await h.away(card("Gus"), "glance");
			await h.click(text(`${card("Gus")} [data-kurowire-answer]`, "Asks you: Which of the two?"));
			await h.see(`document.activeElement?.closest('${card("Gus")} form') != null`);
			await h.calm();
			await h.there(field);
			assert.equal(await stands(), "Captain ");
			await press(`${composer("Fay")}:not([data-behind] *)`);
			// As long as its own conversation takes to come.
			await nap(3000);
			assert.equal(await stands(), "Captain ");
		});
		it("is answered there in one's own words, and they get to the agent", async () => {
			await goTo("Fay");
			await press(`${still("Fay")} form textarea`);
			await h.write("Nemo");
			await press(button("Fay", "Submit"));
			assert.match(await toldTo("Fay", /So be it/u), phone ? /Nemo/u : /Captain Nemo/u);
			await h.says(phone ? still("Fay") : card("Fay"), "So be it.");
			await needsNobody("Fay");
		});
		it("is declined there, and the agent hears of that", async () => {
			await goTo("Gus");
			await press(button("Gus", "Decline"));
			assert.match(await toldTo("Gus", /So be it/u), /declined/u);
			await needsNobody("Gus");
		});
		it("is given there where it is a right, and the agent goes on", async () => {
			await goTo("Hal");
			await press(button("Hal", "Review"));
			await press(text('[role="dialog"] button', "Approve"));
			assert.match(await toldTo("Hal", /So be it/u), /resolved/u);
		});
		it("is refused there where it is a right, and the agent hears of that", async () => {
			await goTo("Ira");
			await press(button("Ira", "Decline"));
			assert.match(await toldTo("Ira", /So be it/u), /declined/u);
		});
		it("wrote no error to the page", () => noErrors(h));
	});
}
