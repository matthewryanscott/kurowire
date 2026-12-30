// Roles on the page, by the mouse and the keys: given to an agent, changed for it alone, written, saved, moved, deleted
// and put back.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type FolderPath, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { person, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { type Desk, desk } from "./desk.ts";
import { dialog, field, found, head, panel, submit, text } from "./elements.ts";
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

	const AGENT = dialog("agent");
	/** In the settings, or in a window over the agent one is for. */
	const ROLES = `:is(${dialog("roles")}, ${panel("roles")})`;
	const SAYS = field("role-says");
	const ORIGIN = `${AGENT} [data-kurowire-role-origin]`;
	const [NAME, TEXT] = [`${ROLES} ${field("role-name")}`, `${ROLES} ${field("role-text")}`];
	const DEFAULTS = '[data-kurowire-defaults="roles"]';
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
			const leaves = `${dialog("leave")} [data-kurowire-submit]`;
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
			// Nothing is chosen for a person: a new agent has no role until they give it one.
			await spawning();
			assert.deepEqual([await value(field("role")), await value(SAYS)], ["", ""]);
			await h.role("Builder");
			assert.match(await value(SAYS), /^Implement the task/u);
			await h.says(ORIGIN, "This is the saved Builder. What you change here is for");
			await h.click(field("role"));
			const list = await h.words(`${AGENT} [role="listbox"]`);
			for (const words of [
				"Project: only in Shop",
				"Ours, for Shop.",
				"Global: in every project",
				"Defaults",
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
			await h.role("Builder");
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
			await h.role("Builder");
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

		it("keeps all that was written for an agent, however many roles are picked after it", async () => {
			await spawning();
			await h.fill(SAYS, "A long text for this agent.");
			await h.role("Tester");
			await h.role("Writer");
			await h.fill(SAYS, "And another one.");
			await h.role("Debugger");
			const back = "[data-kurowire-written]";
			await h.click(back);
			assert.equal(await value(SAYS), "And another one.");
			await h.click(back);
			assert.equal(await value(SAYS), "A long text for this agent.");
			await h.click(back);
			assert.equal(await value(SAYS), "And another one.");
		});

		it("takes by Enter a role whose name fits, and not one that only says the word", async () => {
			for (const [written, role] of [
				["Docs", "Docs"],
				["Security", "Security"],
				["Code", "Code"],
				["rese", "Researcher"],
			] as const) {
				await spawning();
				await h.role(written);
				assert.equal(await value(field("role")), role);
				await shut();
			}
			// By a press as well: one of its own, and none.
			await spawning();
			await h.click(field("role"));
			await h.write("Docs");
			await h.click(text(`${AGENT} [role="option"]`, "“Docs”"));
			await h.says(ORIGIN, "has this role.");
			assert.equal(await value(field("role")), "Docs");
			await h.click(field("role"));
			await h.over("");
			await h.click(text(`${AGENT} [role="option"]`, "No role"));
			await h.says(ORIGIN, "No role: it does what you ask of it.");
			assert.equal(await value(field("role")), "");
			await shut();
			// From the dock too, where there is no role to write.
			await h.click("[data-kurowire-roles]");
			await h.write("security");
			await h.key("Enter");
			await h.there("[data-kurowire-role-menu]");
			assert.equal(await h.has(AGENT), false);
			// The way from there is to make one of that name.
			await h.over("Fresh eyes");
			await h.click(text("[data-kurowire-role-menu] button", "New role “Fresh eyes”"));
			await h.there(ROLES);
			assert.equal(await value(NAME), "Fresh eyes");
		});

		it("takes the marked one by Tab, and goes on to what it says", async () => {
			await spawning();
			await h.write("test");
			await h.key("Tab");
			assert.deepEqual(
				[await value(field("role")), (await value(SAYS)).startsWith("Try to break")],
				["Tester", true],
			);
			assert.equal(await h.js("document.activeElement.dataset.kurowireField"), "role-says");
		});

		it("can be none: emptied, an agent has no role and does what one asks of it", async () => {
			await spawning();
			await h.over("");
			await h.key("Tab");
			await h.says(ORIGIN, "No role: it does what you ask of it.");
			assert.deepEqual([await value(field("role")), await value(SAYS)], ["", ""]);
			await h.fill(field("name"), "Free");
			await h.click(submit("agent"));
			await h.gone(AGENT);
			const free = named(await w.settled("agents", (all) => all.some(({ name }) => name === "Free")), "Free");
			assert.deepEqual([free.role, free.brief, free.operator], ["", "", false]);
			await w.as(({ edit }, ctx) => edit.remove({ ids: [free.id], archive: true }, ctx));
		});

		it("tells a text of one's own from what the role said earlier, and says when the saved one is gone", async () => {
			const id = await save({ name: "Keeper", brief: "One." });
			const kay = await w.add("Kay", ["ok"], { x: 520, y: 0, role: "Keeper", brief: "One." });
			await save({ name: "Keeper", brief: "Two." }, { id });
			await h.calm();
			const edits = async () => {
				await h.menuOn(head("Kay"));
				await h.choose("Edit role and name");
			};
			await edits();
			await h.says(ORIGIN, "This is what Keeper said earlier. The saved one was changed since.");
			await h.click("[data-kurowire-as-saved]");
			assert.equal(await value(SAYS), "Two.");
			// Gone while the dialog shows it.
			await remove(id);
			await h.says(ORIGIN, "The saved Keeper was deleted. Kay keeps what it said.");
			await shut();
			await w.as(({ edit }, ctx) => edit.remove({ ids: [kay], archive: true }, ctx));
		});

		it("is given in a cell without the ability to spawn, whichever way one comes to an operator's", async () => {
			const { id: cell } = await w.as(({ edit }, ctx) =>
				edit.makeCell({ name: "Web", members: [], x: 700, y: 0 }, ctx),
			);
			const inWeb = async (role: () => Promise<unknown>, name: string) => {
				await h.calm();
				await h.click("[data-kurowire-spawn-in]");
				await h.there(AGENT);
				await role();
				await h.fill(field("name"), name);
				await h.click(submit("agent"));
				await h.gone(AGENT);
				return named(await w.settled("agents", (all) => all.some((agent) => agent.name === name)), name);
			};
			const lead = await inWeb(() => h.role("Lead"), "One");
			assert.deepEqual([lead.role, lead.operator, lead.cell, lead.brief !== ""], ["Lead", false, cell, true]);
			await w.as(({ edit }, ctx) => edit.remove({ ids: [lead.id], archive: true }, ctx));
			const chief = await inWeb(async () => {
				await h.click(field("role"));
				await h.write("Chief");
				await h.click(button("New role “Chief”", AGENT));
				await h.write("Lead them.");
				await h.click(`${ROLES} [data-kurowire-toggle="role-operator"]`);
				await h.click(SAVE);
				await h.gone(ROLES);
				await h.fill(SAYS, "Something else.");
				await h.click("[data-kurowire-as-saved]");
			}, "Two");
			assert.deepEqual([chief.role, chief.operator, chief.brief], ["Chief", false, "Lead them."]);
			assert.equal((await one("Chief")).operator, true);
			await w.as(async ({ edit }, ctx) => {
				await edit.remove({ ids: [chief.id], archive: true }, ctx);
				await edit.dissolveCell({ id: cell }, ctx);
			});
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
			// To all of them and back, the new cell under them stays.
			for (const back of [() => h.key("Escape"), () => h.click("[data-kurowire-role-close]")]) {
				await h.click("[data-kurowire-cell-roles]");
				await h.click("[data-kurowire-role-menu] [data-kurowire-manage-roles]");
				await h.says(dialog("roles"), "Ours, for Shop.");
				await back();
				await h.gone(dialog("roles"));
				await h.there(dialog("cell"));
			}
			await h.click("[data-kurowire-cell-roles]");
			await h.there('[data-kurowire-role-menu] [data-kurowire-role="Reviewer"]');
			// Nobody is an operator there.
			assert.equal(await h.count("[data-kurowire-bare-operator]"), 0);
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

		it("saves what one wrote for an agent as a role of the project, and has one's own Builder for the default", async () => {
			await spawning();
			await h.role("Builder");
			await h.fill(field("name"), "Iris");
			await h.fill(SAYS, "Build it our way.");
			await h.click('[data-kurowire-open-role="keep"]');
			await h.there(ROLES);
			assert.deepEqual([await value(NAME), await value(TEXT)], ["Builder", "Build it our way."]);
			await h.says(ROLES, "Used instead of the default Builder, in Shop.");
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
			await h.role("Builder");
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

		it("folds the defaults below one's own, changes one in its place, and sets it back", async () => {
			await openRoles();
			await h.there(`${DEFAULTS} [aria-expanded="false"]`);
			assert.equal(await h.count(row("Tester")), 0);
			await h.click(`${DEFAULTS} [aria-expanded]`);
			await h.reach(row("Tester"));
			await h.click(row("Tester"));
			await h.fill(TEXT, "Break it, our way.");
			await h.click(SAVE);
			await h.says(row("Tester"), "Changed");
			const isDefault = ({ at, name }: { at: string; name: string }) => at === "kurowire" && name === "Tester";
			const says = async (brief: RegExp) =>
				assert.ok(
					(await here(({ roles }) => roles.some((each) => isDefault(each) && brief.test(each.brief)))).roles
						.length,
				);
			await says(/^Break it, our way/u);
			await h.click("[data-kurowire-role-original]");
			await h.says(HISTORY, "This is Kurowire's text. Save sets it back.");
			await h.click(SAVE);
			await says(/^Try to break/u);
			await h.gone(`${row("Tester")} [class*="changed"]`);
		});

		it("has new agents start with the role one marks, where one can take another or none", async () => {
			const FIRST = `${ROLES} [data-kurowire-toggle="role-first"]`;
			const marks = async (name: string) => {
				await openRoles();
				await h.reach(row(name));
				await h.click(row(name));
				await h.click(FIRST);
			};
			await marks("Builder");
			await h.says(FIRST, "On every grid in Shop.");
			await h.click(SAVE);
			await h.there(`${row("Builder")} [data-kurowire-role-first]`);
			await shut();
			await spawning();
			assert.deepEqual([await value(field("role")), await value(SAYS)], ["Builder", "Build it our way, twice."]);
			await h.over("");
			await h.key("Tab");
			assert.equal(await value(field("role")), "");
			await shut();
			await marks("Price tester");
			await h.says("[data-kurowire-first-instead]", "Instead of Builder");
			await h.shot("role-first");
			await h.click(SAVE);
			await h.there(`${row("Price tester")} [data-kurowire-role-first]`);
			await h.gone(`${row("Builder")} [data-kurowire-role-first]`);
			// Marked for every project, another one says that it isn't what they start with here.
			await h.click(row("Bard 2"));
			await h.click(FIRST);
			await h.says(ROLES, "Here they start with Price tester");
			await h.click("[data-kurowire-role-discard]");
			// An operator without a role stays one.
			await shut();
			await h.click("[data-kurowire-roles]");
			await h.shot("role-first-menu");
			await h.click("[data-kurowire-bare-operator]");
			await h.there(AGENT);
			assert.equal(await value(field("role")), "");
			await shut();
			await marks("Price tester");
			await h.click(SAVE);
			await h.gone("[data-kurowire-role-first]");
		});

		it("deletes all defaults by one question, and brings them back", async () => {
			await openRoles();
			await h.click(`${DEFAULTS} [aria-expanded]`);
			await h.reach(row("Tester"));
			await h.click(row("Tester"));
			await h.click("[data-kurowire-delete-role]");
			await h.click(submit("delete-role"));
			await h.there("[data-kurowire-bring-defaults]");
			await h.reach("[data-kurowire-delete-defaults]");
			await h.click("[data-kurowire-delete-defaults]");
			await h.says(dialog("delete-defaults"), "Agents that have one keep it, with the text it has for them.");
			await h.key("Escape");
			await h.gone(dialog("delete-defaults"));
			await h.click("[data-kurowire-delete-defaults]");
			await h.click(submit("delete-defaults"));
			await h.says(DEFAULTS, "The defaults are deleted.");
			await shut();
			// Nowhere else either: one spawns without them.
			await spawning();
			await h.click(field("role"));
			assert.equal(await h.count(`${AGENT} [data-kurowire-role="Lead"]`), 0);
			await shut();
			await openRoles();
			await h.reach("[data-kurowire-bring-defaults]");
			await h.click("[data-kurowire-bring-defaults]");
			await h.there(`${DEFAULTS} [aria-expanded="false"]`);
			await h.gone("[data-kurowire-bring-defaults]");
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
			await h.says(dialog("leave"), "What you wrote in Bard isn't saved, and is lost.");
			await h.key("Escape");
			await h.gone(dialog("leave"));
			assert.equal(await value(TEXT), "Sing.");
			// Written back to what is saved, there is nothing to lose.
			await h.fill(TEXT, "Rhyme.");
			await h.key("Escape");
			await h.gone(ROLES);
		});

		it("asks at every way out while anything is unsaved, in a role one isn't looking at too", async () => {
			await openRoles();
			await h.click(row("Bard"));
			await h.fill(TEXT, "Much written.");
			await h.click(row("Builder"));
			await h.click("[data-kurowire-role-close]");
			await h.says(dialog("leave"), "What you wrote in Bard isn't saved");
			await h.click(submit("leave"));
			await h.gone(ROLES);
			// For an agent: it gets the role that was saved for it, and the other one isn't lost.
			await spawning();
			await h.role("Builder");
			await h.fill(SAYS, "For the agent.");
			await h.click("[data-kurowire-open-role]");
			await h.there(ROLES);
			await h.click(row("Bard"));
			await h.fill(TEXT, "Written again.");
			await h.click(row("Builder"));
			await h.click(SAVE);
			await h.says(dialog("leave"), "What you wrote in Bard isn't saved");
			await h.key("Escape");
			await h.gone(dialog("leave"));
			await h.click(row("Bard"));
			assert.equal(await value(TEXT), "Written again.");
			await h.click(SAVE);
			await one("Bard", {}, ({ brief }) => brief === "Written again.");
			await h.gone(ROLES);
			assert.deepEqual([await value(field("role")), await value(SAYS)], ["Bard", "Written again."]);
		});

		it("lists each new role one has begun until it is saved, and a copy takes the place of none", async () => {
			await openRoles();
			await h.click("[data-kurowire-make-role]");
			await h.write("Half done");
			await h.fill(TEXT, "So far.");
			await h.click("[data-kurowire-make-role]");
			await h.write("Another");
			await h.click(row("Bard"));
			await h.click("[data-kurowire-copy-role]");
			assert.equal(await h.count(`${ROLES} fieldset[aria-label="New"] [role="option"]`), 3);
			await h.click(row("Half done"));
			assert.deepEqual([await value(NAME), await value(TEXT)], ["Half done", "So far."]);
			// The arrows go through those too.
			await h.focus(`${ROLES} [role="listbox"]`);
			await h.key("ArrowDown");
			await h.see(`${found(NAME)}.value === "Another"`);
			await h.key("ArrowUp");
			await h.see(`${found(NAME)}.value === "Half done"`);
			await h.click("[data-kurowire-role-discard]");
			await h.gone(row("Half done"));
			await h.key("Escape");
			await h.says(dialog("leave"), "Another and Bard");
			await h.click(submit("leave"));
			await h.gone(ROLES);
			await openRoles();
			assert.equal(await h.count(`${ROLES} fieldset[aria-label="New"]`), 0);
		});

		it("goes through them by the arrows, and finds one by what it says", async () => {
			await openRoles();
			await h.click(`${ROLES} input[type="search"], ${ROLES} [aria-label="Search roles"]`);
			await h.write("abuse nothing here");
			await h.says(ROLES, "No role has that in it");
			await h.over("smallest change");
			await h.key("ArrowDown");
			await h.there('[data-kurowire-role-form="Debugger"]');
			await h.over("");
			await h.focus(`${ROLES} [role="listbox"]`);
			await h.key("ArrowUp");
			await h.gone('[data-kurowire-role-form="Debugger"]');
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
			await h.write("Roles of agents");
			await h.click(text('[role="option"]', "Roles of agents"));
			await h.there(ROLES);
			await h.click("[data-kurowire-make-role]");
			await h.write("builder");
			await h.says(ROLES, "Shop has a role named Builder already");
			assert.equal(await h.js(`${found(SAVE)}.disabled`), true);
		});

		it("keeps what one wrote on their page for when one comes back, by Pi's sidebar or after a reload", async () => {
			await h.click(text("nav a", "Roles"));
			await h.click('[data-kurowire-library] [data-kurowire-role="Builder"]');
			const page = `[data-kurowire-library] ${field("role-text")}`;
			await h.fill(page, "Written on the page.");
			await h.click(text("nav a", "Kurowire library"));
			await h.says("[data-kurowire-library]", "Protocols");
			await h.click(text("nav a", "Roles"));
			await h.see(`${found(page)}?.value === "Written on the page."`);
			await h.says("[data-kurowire-library]", "Not saved");
			await h.js("location.reload()");
			await h.see(`${found(page)}?.value === "Written on the page."`);
			await h.click("[data-kurowire-role-discard]");
			await h.see(`${found(page)}?.value !== "Written on the page."`);
			await h.click(text("nav a", "Kurowire"));
			await h.there("[data-kurowire-stage]");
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
		it("shows a role of the project around it as that, and changes it for all in there", async () => {
			const outer = await w.asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const by = { kind: "person", person: w.owner.person } as const;
				const input = { folder: w.folder as FolderPath };
				return (await makeWorkspace(things, Project, { workspace: w.pi, name: "Studio", input, by }, ctx))
					.workspace;
			});
			await save({ name: "Critic of all", brief: "Doubt." }, {}, { place: outer });
			await w.link.root(async (ctx) => {
				const pi = sure(withTicks(await ctx.get(Workspace, { workspace: w.pi }), "move"));
				await pi.moveWorkspace({ workspace: w.home, to: outer }, ctx);
			}, context);
			await h.page.open(targetPath([w.pi, outer, w.home], { kind: "thing", workspace: w.home, thing: w.grid }));
			await h.there("[data-kurowire-stage]");
			await openRoles();
			await h.reach(row("Critic of all"));
			await h.click(row("Critic of all"));
			await h.says(ROLES, "Every project in it, this one too");
			await h.there(text(`${ROLES} [data-kurowire-role-place="outer"]`, "Studio"));
			await h.fill(TEXT, "Doubt all.");
			await h.click(SAVE);
			await one("Critic of all", { place: outer }, ({ brief }) => brief === "Doubt all.");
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
		// In view as it is, wherever one has scrolled to.
		await fits(SAVE);
		await h.js(`${found(ROLES)}.scrollTo(0, 0)`);
		await fits(SAVE);
		await h.click(SAVE);
		await h.gone(ROLES);
		await one(sure(FIFTY[36]), {}, ({ brief }) => brief === "Short.");
		assert.equal(await value(SAYS), "Short.");
		// The list opens where the agent's role is, among them in the order of their numbers.
		await h.click(field("role"));
		await fits(`${AGENT} [data-kurowire-role="${FIFTY[36]}"]`);
		const names = await h.js<string[]>(
			`[...document.querySelectorAll('${AGENT} [data-kurowire-role^="Role number"]')].map((each) => each.dataset.kurowireRole)`,
		);
		assert.deepEqual(names, FIFTY);
	};
	describe("fifty roles with long names on a phone", () => {
		before(() => start({ phone: true }, fifty));
		after(close);
		it("can be picked, opened and saved on a phone", async () => {
			await w.add("Ann", []);
			await h.click('[aria-label="Something new"]');
			const chip = `${dialog("new")} [data-kurowire-role="${FIFTY[36]}"]`;
			await h.reach(chip);
			await h.click(chip);
			await h.there(`${chip}[data-on]`);
			await h.click("[data-kurowire-role-says]");
			await h.reach('[data-kurowire-open-role="edit"]');
			await h.click('[data-kurowire-open-role="edit"]');
			await h.there(ROLES);
			await h.fill(TEXT, "Short.");
			assert.ok(await h.js(`${found(ROLES)}.scrollWidth <= ${found(ROLES)}.clientWidth`));
			await fits(SAVE);
			await h.click(SAVE);
			await h.gone(ROLES);
			await one(sure(FIFTY[36]), {}, ({ brief }) => brief === "Short.");
			assert.equal(await value(SAYS), "Short.");
		});
		it("wrote no error to the page", () => noErrors(h));
	});
	describe("fifty roles with long names in a low window", () => {
		before(() => start({ low: true }, fifty));
		after(close);
		it("can be picked, opened and saved in a low window", picksAndSaves);
		it("wrote no error to the page", () => noErrors(h));
	});
}
