// Pictures of each theme on the same grid, of those in the making too: the grid at work, one agent opened large, a file
// an agent named, the settings, and all of Pi with a session. They go to the folder it is called with; more words are the themes to draw.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import { desk } from "../../../../test/desk.ts";
import { card, dialog, head, LARGE, section, text } from "../../../../test/elements.ts";
import { call, script } from "../../../../test/kit.ts";
import { wears } from "../../../../test/wearing.ts";
import { DRAFTS } from "../../../../themes/drafts.ts";
import { THEMES } from "../../../../themes/list.ts";

const [proof = ".", ...asked] = process.argv.slice(2);
/** One with a day and a night is drawn as each. */
const each = [...THEMES, ...DRAFTS].flatMap(({ day, ...night }) => (day === undefined ? [night] : [night, day]));
const themes = each.filter(({ id }) => asked.length === 0 || asked.includes(id));

const SPOKEN = [
	"The window was held open by a timer that nobody cleared. It is closed now, and a test says so:",
	'```ts\n// Closed once, however often it is asked.\nexport function close(door: Door): number {\n\tclearTimeout(door.timer);\n\treturn door.opened ? 1 : 0;\n}\nconst name: string = "airlock";\n```',
	"- `airlock.ts` has 12 lines less\n- [The plan](https://example.com) is up to date",
].join("\n\n");
const NOTE =
	"# Before we land\n\n- Tests run, all of them\n- The changelog says what people notice\n- Nobody pushes on their own";

const { h, w, close } = await desk();
await writeFile(join(w.folder, "airlock.ts"), `${/```ts\n(?<code>[^`]+)```/u.exec(SPOKEN)?.groups?.code}`);
const shot = async (name: string) => {
	await nap(500);
	await h.page.browser.screenshot(join(proof, `${name}.png`));
	console.log(join(proof, `${name}.png`));
};

const task = { to: "Ann", title: "Close the airlock", details: "Find what holds it open." };
const boss = await w.add(
	"Brain",
	[script(`await tools.assign_task(${JSON.stringify({ tasks: [task] })})`), "Ann is on it."],
	{
		x: 0,
		y: 260,
		operator: true,
		role: "Operator",
	},
);
const ann = await w.add("Ann", [call("bash", { command: "sleep 900" }), "ok"], { x: 520, y: 0, role: "Engineer" });
const bob = await w.add(
	"Bob",
	[call("bash", { command: "nohup sleep 900 > /tmp/airlock.log 2>&1 & echo on" }), SPOKEN],
	{ x: 520, y: 560, role: "Reviewer" },
);
await w.as(async ({ edit }, ctx) => {
	await edit.link({ a: boss, b: ann }, ctx);
	await edit.link({ a: boss, b: bob }, ctx);
	const { id } = await edit.makeCell(
		{ name: "Film crew", members: [], x: 1040, y: 0, goal: "A film of the landing" },
		ctx,
	);
	await edit.link({ a: boss, b: id }, ctx);
	for (const [name, role] of [
		["Lumen", "Light"],
		["Fenn", "Motion"],
		["Iris", "Sound"],
	] as const) {
		await edit.addAgent({ name, role, cell: id }, ctx);
	}
	await edit.addNote({ name: "Checklist", text: NOTE, x: 1040, y: 560 }, ctx);
	await edit.openSector({ name: "Site", kind: "shared" }, ctx);
});
await w.makeSession("Solo");
await w.tell(bob, "Why does the airlock stay open?");
await w.tell(boss, "The airlock stays open. Have somebody look.");
await h.there(`${card("Ann")}[data-tone="working"]`);
await h.says(card("Bob"), "12 lines less");
await nap(1500);

for (const theme of themes) {
	await h.js(wears(theme));
	await h.calm();
	await shot(`${theme.id}-grid`);
	await h.select("Bob");
	await h.gridKey("i");
	await shot(`${theme.id}-selected`);
	await h.gridKey("i");
	await h.gridKey("f");
	await h.there(LARGE);
	await shot(`${theme.id}-large`);
	await h.gridKey("Escape");
	await h.gone(LARGE);
	await h.click(text(`${card("Bob")} [data-mention-open]`, "airlock.ts"));
	await h.there(`${dialog("shown")} [data-files-pane-file]`);
	await shot(`${theme.id}-file`);
	await h.key("Escape");
	await h.gone(dialog("shown"));
	await h.click("[data-kurowire-settings]");
	for (const name of ["look", "roles", "grid"]) {
		await h.click(section(name));
		await shot(`${theme.id}-settings-${name}`);
	}
	await h.key("Escape");
	await h.gone(dialog("settings"));
	await h.js(wears(theme, true));
	await shot(`${theme.id}-all-grid`);
	await h.menuOn(head("Bob"));
	await h.choose("Go to its session");
	await h.there("[data-coding-session]");
	await shot(`${theme.id}-all-session`);
	await h.click(text("nav a", "Kurowire"));
	await h.there("[data-kurowire-stage]");
}
await close();
process.exit(0);
