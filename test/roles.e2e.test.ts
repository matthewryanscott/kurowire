// Roles on the page, by the mouse and the keys: given to an agent, changed for it alone, written, saved, moved, deleted
// and put back.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { dialog, field, found, head, submit, text } from "./elements.ts";
import { type Hands, noErrors } from "./hands.ts";
import type { World } from "./kit.ts";
import { named } from "./lists.ts";
import { joins, rolesIn } from "./role-kit.ts";
import "./proof.ts";
import { stepsIn } from "./steps.ts";

if (process.env.PI_ROAM_BROWSER_TESTS === "1") {
	let d: Desk;
	let h: Hands;
	let w: World;
	const { here, one, save, remove, listed } = rolesIn(() => w);
	const { asAgent } = stepsIn(() => w);
	const start = async (
		options: Parameters<typeof desk>[0] = {},
		crew: () => Promise<unknown> = async () => undefined,
	) => {
		d = await desk(options);
		({ h, w } = d);
		await crew();
	};
	const close = () => d?.close();

	const [AGENT, ROLES] = [dialog("agent"), dialog("roles")];
	const SAYS = field("role-says");
	const ORIGIN = `${AGENT} [data-kurowire-role-origin]`;
	const [NAME, TEXT] = [`${ROLES} ${field("role-name")}`, `${ROLES} ${field("role-text")}`];
	const SAVE = "[data-kurowire-save-role]";
	const HISTORY = "[data-kurowire-role-history]";
	const MEANWHILE = "[data-kurowire-role-meanwhile]";
	const row = (name: string) => `${ROLES} [data-kurowire-role="${name}"]`;
	const button = (words: string, within = ROLES) => text(`${within} button`, words);
	const value = (what: string) => h.js<string>(`${found(what)}.value`);
	const spawning = async () => {
		await h.gridKey("a");
		await h.there(AGENT);
	};
	/** Closes whatever is open, whether something is written in it or not. */
	const shut = async () => {
		for (let tries = 0; tries < 6 && (await h.has("[data-kurowire-dialog]")); tries++) {
			const leaves = `${dialog("leave-roles")} [data-kurowire-submit]`;
			await ((await h.has(leaves)) ? h.click(leaves) : h.key("Escape"));
			await h.page.browser.evaluate("new Promise((next) => setTimeout(next, 200))");
		}
	};
	const openRoles = async () => {
		await h.click("[data-kurowire-more]");
		await h.choose("Roles");
		await h.there(ROLES);
	};

	describe("the role of an agent", () => {
		before(() =>
			start({}, async () => {
				await save({ name: "Reviewer", brief: "Ours, for Shop." });
				await save(
					{ name: "Release manager for the Mac, Windows and Linux apps", brief: "Release it.", operator: true },
					{ to: "global" },
				);
				await w.add("Ann", ["ok"], { x: 0, y: 0, role: "Reviewer", brief: "Ours, for Shop." });
			}),
		);
		beforeEach(shut);
		after(close);

		it("is one with what it says: picked from a list that says what each is for and where it is from", async () => {
			await spawning();
			assert.deepEqual(
				[await value(field("role")), (await value(SAYS)).startsWith("Implement the task")],
				["Builder", true],
			);
			await h.says(ORIGIN, "This is the saved Builder. What you change here is for");
			await h.click(field("role"));
			const list = await h.words(`${AGENT} [role="listbox"]`);
			for (const words of [
				"Project: only in Shop",
				"Ours, for Shop.",
				"Global: in every project",
				"Kurowire: comes with it",
				"Try to break what you are given.",
			]) {
				assert.ok(list.includes(words), words);
			}
			// Of two of one name the nearer is there, and no other.
			assert.equal(await h.count(`${AGENT} [data-kurowire-role="Reviewer"]`), 1);
			await h.click(`${AGENT} [data-kurowire-role="Reviewer"]`);
			await h.gone(`${AGENT} [role="listbox"]`);
			assert.deepEqual([await value(field("role")), await value(SAYS)], ["Reviewer", "Ours, for Shop."]);
			await h.there(`${AGENT} [data-kurowire-role-at="project"]`);
		});

		it("is given by the keys alone: a few letters, Enter, and Enter once more", async () => {
			await spawning();
			await h.write("rel");
			await h.see(`${found(field("role"))}.getAttribute("aria-expanded") === "true"`);
			// The field has the focus, and says which row the keys are on.
			assert.match(
				await h.js(
					`document.getElementById(${found(field("role"))}.getAttribute("aria-activedescendant")).textContent`,
				),
				/^Release manager/u,
			);
			await h.key("Enter");
			await h.key("Enter");
			await h.gone(AGENT);
			const agents = await w.settled("agents", (all) => all.length === 2);
			const manager = sure(agents.find(({ role }) => role.startsWith("Release manager")));
			assert.deepEqual([manager.brief, manager.operator], ["Release it.", true]);
			await w.as(({ edit }, ctx) => edit.remove({ ids: [manager.id], archive: true }, ctx));
		});

		it("goes up and down its list by the arrows, and Escape shuts that alone", async () => {
			await spawning();
			await h.key("ArrowDown");
			await h.key("ArrowDown");
			await h.key("ArrowUp");
			await h.key("ArrowUp");
			await h.key("Enter");
			assert.equal(await value(field("role")), "Lead");
			await h.key("ArrowDown");
			await h.there(`${AGENT} [role="listbox"]`);
			await h.key("Escape");
			await h.gone(`${AGENT} [role="listbox"]`);
			assert.deepEqual([await value(field("role")), await h.has(AGENT)], ["Lead", true]);
		});

		it("says when it is changed for one agent, leaves the saved one as it is, and goes back to it", async () => {
			await h.calm();
			await h.menuOn(head("Ann"));
			await h.choose("Edit role and name");
			await h.fill(SAYS, "Ours, and Ann's.");
			await h.says(ORIGIN, "Changed for Ann only. The saved Reviewer says something else.");
			await h.says(`${AGENT} form`, "Changed");
			await h.click(submit("agent"));
			await h.gone(AGENT);
			assert.equal((await w.settled("agents", (all) => named(all, "Ann").brief === "Ours, and Ann's.")).length, 1);
			assert.equal((await one("Reviewer")).brief, "Ours, for Shop.");
			await h.menuOn(head("Ann"));
			await h.choose("Edit role and name");
			// Another role takes the place of what was written, and that can be had again.
			await h.role("Tester");
			await h.click(button("Bring back what you wrote", AGENT));
			assert.equal(await value(SAYS), "Ours, and Ann's.");
			await h.role("Reviewer");
			assert.equal(await value(SAYS), "Ours, for Shop.");
			await h.fill(SAYS, "Something else.");
			await h.click("[data-kurowire-as-saved]");
			assert.equal(await value(SAYS), "Ours, for Shop.");
		});

		it("is one of its own where nobody saved it: with a text of its own, or that of the one before", async () => {
			await spawning();
			await h.role("Tax auditor");
			await h.says(ORIGIN, "has this role.");
			assert.equal(await value(SAYS), "");
			await h.click(button("Start from Builder", AGENT));
			assert.match(await value(SAYS), /^Implement the task/u);
			await h.click(submit("agent"));
			await h.gone(AGENT);
			const auditor = sure(
				(await w.settled("agents", (all) => all.length === 2)).find(({ role }) => role === "Tax auditor"),
			);
			assert.match(auditor.brief, /^Implement the task/u);
			await w.as(({ edit }, ctx) => edit.remove({ ids: [auditor.id], archive: true }, ctx));
		});

		it("offers each role from the dock and to a new cell, where nobody is an operator", async () => {
			await h.click("[data-kurowire-roles]");
			await h.write("test");
			await h.key("Enter");
			await h.there(AGENT);
			assert.deepEqual(
				[await value(field("role")), (await value(SAYS)).startsWith("Try to break")],
				["Tester", true],
			);
			await shut();
			await h.menuAt(await h.bare());
			await h.choose("New cell");
			await h.click("[data-kurowire-cell-roles]");
			await h.there('[data-kurowire-role-menu] [data-kurowire-role="Reviewer"]');
			assert.equal(await h.count('[data-kurowire-role-menu] [data-kurowire-role="Lead"]'), 0);
			await h.click('[data-kurowire-role-menu] [data-kurowire-role="Reviewer"]');
			await h.click('[data-kurowire-cell-role="Reviewer"]');
			await h.click(submit("cell"));
			await h.gone(dialog("cell"));
			const crew = await w.settled("agents", (all) => all.length === 3);
			assert.deepEqual(
				crew.filter(({ cell }) => cell !== null).map(({ brief }) => brief),
				["Ours, for Shop.", "Ours, for Shop."],
			);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("the roles there are", () => {
		before(() => start({}, () => w.add("Ann", ["ok"], { x: 0, y: 0, role: "Poet" })));
		beforeEach(shut);
		after(close);

		it("saves what one wrote for an agent as a role of the project, and has one's own Builder for Kurowire's", async () => {
			await spawning();
			await h.fill(field("name"), "Iris");
			await h.fill(SAYS, "Build it our way.");
			await h.click('[data-kurowire-open-role="keep"]');
			await h.there(ROLES);
			assert.deepEqual([await value(NAME), await value(TEXT)], ["Builder", "Build it our way."]);
			await h.says(ROLES, "Used instead of Kurowire's Builder, in Shop.");
			await h.click(SAVE);
			await h.gone(ROLES);
			// What was typed about the agent is still there, and it has the role as it is saved now.
			assert.equal(await value(field("name")), "Iris");
			await h.says(ORIGIN, "This is the saved Builder.");
			await h.there(`${AGENT} [data-kurowire-role-at="project"]`);
			assert.deepEqual(listed((await here()).roles), [["Builder", "project", "Build it our way."]]);
			// Again, it is the same role that is changed, not another of its name.
			await h.fill(SAYS, "Build it our way, twice.");
			await h.click('[data-kurowire-open-role="put"]');
			await h.click(SAVE);
			await h.gone(ROLES);
			await one("Builder", {}, ({ brief }) => brief.endsWith("twice."));
			assert.equal(listed((await here()).roles).length, 1);
			await shut();
			await spawning();
			assert.equal(await value(SAYS), "Build it our way, twice.");
		});

		it("makes one from the list with the name one looked for, and gives it to the agent", async () => {
			await spawning();
			await h.click(field("role"));
			await h.write("Price tester");
			await h.click(button("New role “Price tester”", AGENT));
			await h.there(ROLES);
			assert.equal(await h.js(`document.activeElement === ${found(TEXT)}`), true);
			await h.write("Try prices nobody thought of.");
			// Sent from the keys, it doesn't send the agent's dialog around it.
			await h.key("Enter", { meta: true });
			await h.gone(ROLES);
			assert.deepEqual(
				[await value(field("role")), await value(SAYS)],
				["Price tester", "Try prices nobody thought of."],
			);
			assert.equal((await w.agents()).length, 1);
		});

		it("makes, renames, copies and moves one, and asks before other projects lose it", async () => {
			await openRoles();
			await h.click("[data-kurowire-make-role]");
			await h.write("Poet");
			await h.fill(TEXT, "Rhyme.");
			await h.click('[data-kurowire-role-place="global"]');
			await h.says(ROLES, "Every project, on every grid");
			await h.click(SAVE);
			assert.equal((await one("Poet")).at, "global");
			// Who has it on this grid is told by name, and keeps what it has.
			await h.says("[data-kurowire-having]", "On this grid Ann has this role, and keeps it as it is for it.");
			assert.equal((await w.agent("Ann")).brief, "");
			await h.fill(NAME, "Bard");
			await h.click(SAVE);
			await one("Bard");
			await h.click("[data-kurowire-copy-role]");
			assert.equal(await value(NAME), "Bard 2");
			await h.click(SAVE);
			await one("Bard 2");
			await h.click(row("Bard"));
			await h.click('[data-kurowire-role-place="project"]');
			await h.click(SAVE);
			await h.says(dialog("narrow-role"), "Other projects don't offer it any more.");
			await h.key("Escape");
			await h.gone(dialog("narrow-role"));
			assert.equal((await one("Bard")).at, "global");
			await h.click(SAVE);
			await h.click(submit("narrow-role"));
			await one("Bard", {}, ({ at }) => at === "project");
		});

		it("deletes one only once one says so, and puts it back", async () => {
			await openRoles();
			await h.click(row("Bard"));
			await h.click("[data-kurowire-delete-role]");
			await h.says(dialog("delete-role"), "No grid in Shop offers it any more.");
			await h.key("Escape");
			await h.gone(dialog("delete-role"));
			assert.equal((await one("Bard")).gone, false);
			await h.click("[data-kurowire-delete-role]");
			await h.click(submit("delete-role"));
			await one("Bard", {}, ({ gone }) => gone);
			await h.there(
				`js:[...document.querySelectorAll('${ROLES} fieldset')].find((each) => each.textContent.startsWith("Deleted lately") && each.textContent.includes("Bard"))`,
			);
			await h.reach(row("Bard"));
			await h.click(row("Bard"));
			await h.says("[data-kurowire-role-reading]", "Deleted by");
			await h.click("[data-kurowire-put-back]");
			await one("Bard", {}, ({ gone }) => !gone);
			await h.there('[data-kurowire-role-form="Bard"]');
		});

		it("leaves Kurowire's own as they are, and makes a copy to change", async () => {
			await openRoles();
			await h.reach(row("Tester"));
			await h.click(row("Tester"));
			await h.says("[data-kurowire-role-reading]", "This one comes with Kurowire and stays as it is.");
			assert.equal(await h.count(`${ROLES} [data-kurowire-delete-role]`), 0);
			await h.click("[data-kurowire-copy-role]");
			await h.fill(TEXT, "Break it, our way.");
			await h.click(SAVE);
			assert.equal((await one("Tester")).brief, "Break it, our way.");
			await h.says(`js:${found(`${ROLES} [role="listbox"]`)}`, "Not used here: Shop has its own");
		});

		it("keeps what one wrote in one while one looks at another, and asks before all of it is left", async () => {
			await openRoles();
			await h.click(row("Bard"));
			await h.fill(TEXT, "Sing.");
			await h.click(row("Builder"));
			await h.says(row("Bard"), "Not saved");
			await h.click(row("Bard"));
			assert.equal(await value(TEXT), "Sing.");
			await h.key("Escape");
			await h.says(dialog("leave-roles"), "What you wrote in Bard isn't saved.");
			await h.key("Escape");
			await h.gone(dialog("leave-roles"));
			assert.equal(await value(TEXT), "Sing.");
			// Written back to what is saved, there is nothing to lose.
			await h.fill(TEXT, "Rhyme.");
			await h.key("Escape");
			await h.gone(ROLES);
		});

		it("goes through them by the arrows, and finds one by what it says", async () => {
			await openRoles();
			await h.click(`${ROLES} input[type="search"], ${ROLES} [aria-label="Search roles"]`);
			await h.write("abuse nothing here");
			await h.says(ROLES, "No role has that in it");
			await h.over("smallest change");
			await h.key("ArrowDown");
			await h.there('[data-kurowire-role-reading="Debugger"]');
			await h.over("");
			await h.focus(`${ROLES} [role="listbox"]`);
			await h.key("ArrowUp");
			await h.gone('[data-kurowire-role-reading="Debugger"]');
			assert.ok(
				await h.js(
					`document.getElementById(document.activeElement.getAttribute("aria-activedescendant")).getAttribute("aria-selected") === "true"`,
				),
			);
		});

		it("says what an operator changed, and has the way back to what a person had written", async () => {
			const id = await save({ name: "Judge", brief: "Fair." }, { to: "global" });
			const boss = await w.add("Boss", ["ok"], { x: 0, y: 700, operator: true });
			await asAgent(boss, (use, ctx) => use.saveRole({ role: "Judge", brief: "Harsh." }, ctx));
			await asAgent(boss, (use, ctx) => use.saveRole({ role: "Judge", brief: "Harsher." }, ctx));
			await openRoles();
			await h.click(row("Judge"));
			await h.says(HISTORY, "Saved by Boss, an operator of");
			await h.click("[data-kurowire-role-before]");
			assert.equal(await value(TEXT), "Fair.");
			await h.says(HISTORY, "This is what it was before Boss changed it. Save puts it back.");
			assert.equal((await one("Judge")).brief, "Harsher.");
			await h.click(SAVE);
			await one("Judge", {}, (role) => role.brief === "Fair." && role.id === id);
			await h.gone("[data-kurowire-role-before]");
			await asAgent(boss, (use, ctx) => use.saveRole({ role: "Critic", brief: "Doubt." }, ctx));
			await h.click(row("Critic"));
			await h.says(HISTORY, "Made by Boss, an operator of");
		});

		it("says who saved or deleted one while one writes in it, and leaves to them which holds", async () => {
			const mo = await joins(w, await person(w.t, { name: "Mo" }, context), "editor");
			const id = await save({ name: "Scout", brief: "Look." });
			await openRoles();
			await h.click(row("Scout"));
			await h.fill(TEXT, "Look far.");
			await save({ name: "Scout", brief: "Look near." }, { id }, { link: mo });
			await h.says(MEANWHILE, "Changed meanwhile by Mo. Save puts what you wrote in its place.");
			await h.click(button("Show what is saved"));
			assert.equal(await value(TEXT), "Look near.");
			await h.fill(TEXT, "Look far.");
			await save({ name: "Scout", brief: "Look away." }, { id }, { link: mo });
			await h.there(MEANWHILE);
			await h.click(SAVE);
			await one("Scout", {}, ({ brief }) => brief === "Look far.");
			await h.gone(MEANWHILE);
			await h.fill(TEXT, "Look up.");
			await remove(id, { link: mo });
			await h.says(MEANWHILE, "Deleted meanwhile by Mo. Save brings it back with what you wrote.");
			await h.click(SAVE);
			await one("Scout", {}, ({ brief, gone }) => brief === "Look up." && !gone);
			// Not written in, it shows what is there as it changes.
			await save({ name: "Scout", brief: "Look here." }, { id }, { link: mo });
			await h.see(`${found(TEXT)}.value === "Look here."`);
			// Asked about one that goes meanwhile, there is nothing left to ask.
			await h.click("[data-kurowire-delete-role]");
			await h.there(dialog("delete-role"));
			await remove(id, { link: mo });
			await h.gone(dialog("delete-role"));
			await h.says("[data-kurowire-role-reading]", "Deleted by Mo");
			// Nor whether it is to be the project's, once somebody made it that.
			await save({ name: "Scribe", brief: "Write." }, { to: "global" });
			const scribe = await one("Scribe");
			await h.click(row("Scribe"));
			await h.click('[data-kurowire-role-place="project"]');
			await h.click(SAVE);
			await h.there(dialog("narrow-role"));
			await save({ name: "Scribe", brief: "Write." }, { id: scribe.id, to: "project" });
			await h.says(dialog("narrow-role"), "It isn't global any more.");
		});

		it("opens by the command, and refuses a name that is taken", async () => {
			await h.focus("[data-kurowire-stage]");
			await h.key("k", { meta: true });
			await h.write("Kurowire: Roles");
			await h.click(text('[role="option"]', "Kurowire: Roles"));
			await h.there(ROLES);
			await h.click("[data-kurowire-make-role]");
			await h.write("builder");
			await h.says(ROLES, "Shop has a role named Builder already");
			assert.equal(await h.js(`${found(SAVE)}.disabled`), true);
		});

		it("has a page in its project, and one in Global with the protocols of every project", async () => {
			await h.click(text("nav a", "Roles"));
			await h.there("[data-kurowire-library]");
			await h.says("[data-kurowire-library]", "Project: only in Shop");
			assert.doesNotMatch(await h.words("[data-kurowire-library]"), /Protocols/u);
			await h.click(text("a", "Kurowire library"));
			await h.says("[data-kurowire-library]", "Protocols");
			assert.doesNotMatch(await h.words("[data-kurowire-library]"), /Project: only in|Offered in/u);
			await h.click('[data-kurowire-library] [data-kurowire-role="Judge"]');
			await h.fill(`[data-kurowire-library] ${field("role-text")}`, "Fair, always.");
			await h.click(SAVE);
			await one("Judge", {}, ({ brief }) => brief === "Fair, always.");
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("roles for somebody who may change the project, and nothing in Global", () => {
		before(() => start({ inProject: true }));
		beforeEach(shut);
		after(close);

		it("shows a global one as it is, with who can change it, and makes a copy of the project's", async () => {
			const owner = { link: await w.t.client(w.owner, context), place: w.pi };
			await save({ name: "Judge", brief: "Fair." }, { to: "global" }, owner);
			await openRoles();
			await h.click(row("Judge"));
			await h.says("[data-kurowire-role-reading]", "Who has Editor in Global can change this one.");
			await h.click("[data-kurowire-copy-role]");
			await h.says(ROLES, "Used instead of the global Judge, in Shop.");
			assert.equal(await h.count('[data-kurowire-role-place="global"]'), 0);
			await h.click(SAVE);
			await one("Judge", {}, ({ at }) => at === "project");
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	describe("roles for somebody who may only look", () => {
		before(() => start({ looksOnly: true }));
		after(close);

		it("reads them on their page, with nothing to press that would be refused", async () => {
			const owner = { link: await w.t.client(w.owner, context) };
			await save({ name: "Poet", brief: "Rhyme." }, {}, owner);
			await h.click(text("nav a", "Roles"));
			await h.says("[data-kurowire-role-reading]", "Who has Editor in Shop can change this one.");
			assert.equal(
				await h.count("[data-kurowire-make-role], [data-kurowire-copy-role], [data-kurowire-save-role]"),
				0,
			);
		});
		it("wrote no error to the page", () => noErrors(h));
	});

	const FIFTY = Array.from({ length: 50 }, (_, n) => `Role number ${n + 1} with a name that goes on for a while`);
	/** That all of `what` is in the window. */
	const fits = async (what: string) => {
		const { left, right, top, bottom } = await h.box(what);
		const [width, height] = await h.js<[number, number]>("[innerWidth, innerHeight]");
		assert.ok(
			left >= 0 && right <= width && top >= 0 && bottom <= height,
			`${what}: ${left} ${right} ${top} ${bottom} in ${width}x${height}`,
		);
	};
	const fifty = async () => {
		for (const name of FIFTY) {
			await save({ name, brief: "Do it. ".repeat(60) }, { to: "global" });
		}
	};
	/** Picks one of fifty for a new agent, and changes it for good. */
	const picksAndSaves = async () => {
		await h.click("[data-kurowire-add-agent]");
		await h.there(AGENT);
		await h.click(field("role"));
		await h.write("number 37");
		await fits(`${AGENT} [role="listbox"]`);
		await h.key("Enter");
		assert.equal(await value(field("role")), FIFTY[36]);
		await h.reach('[data-kurowire-open-role="edit"]');
		await h.click('[data-kurowire-open-role="edit"]');
		await h.there(ROLES);
		await h.fill(TEXT, "Short.");
		assert.ok(await h.js(`${found(ROLES)}.scrollWidth <= ${found(ROLES)}.clientWidth`));
		await h.reach(SAVE);
		await h.click(SAVE);
		await h.gone(ROLES);
		await one(sure(FIFTY[36]), {}, ({ brief }) => brief === "Short.");
		assert.equal(await value(SAYS), "Short.");
	};
	describe("fifty roles with long names on a phone", () => {
		before(() => start({ phone: true }, fifty));
		after(close);
		it("can be picked, opened and saved on a phone", picksAndSaves);
		it("wrote no error to the page", () => noErrors(h));
	});
	describe("fifty roles with long names in a low window", () => {
		before(() => start({ low: true }, fifty));
		after(close);
		it("can be picked, opened and saved in a low window", picksAndSaves);
		it("wrote no error to the page", () => noErrors(h));
	});
}
