// The grid itself: in every theme, and its panels.
import { later } from "../film.ts";
import {
	type Act,
	CARD,
	card,
	edits,
	idOf,
	item,
	key,
	look,
	looksFrom,
	many,
	prompt,
	type Rule,
	type Stage,
	says,
	see,
	sh,
} from "../kit.ts";
import { loginCrew } from "./login.ts";

const LOGIN_NOTE =
	"# What login must do\n\n- One email field, no password\n- A link works once, for ten minutes\n- Only in the browser that asked\n- Passwords keep working\n\nOpen: what do we show when mail is slow?\n";

const tile = (id: string) => `[data-kurowire-theme-choice="${id}"]`;
const settings = many('[data-kurowire-dialog="settings"]');

/** Opens the settings where the themes are. */
async function atThemes(stage: Stage, ms: number): Promise<void> {
	await stage.film.click("[data-kurowire-settings]", ms);
	await see(stage, `${settings} === 1`);
	await later(ms / 2);
	await stage.film.click('[data-kurowire-section="look"]', ms);
	await see(stage, `${many(tile("pi"))} === 1`);
}
async function leaves(stage: Stage, ms: number): Promise<void> {
	await stage.film.click("[data-kurowire-done]", ms);
	await see(stage, `${settings} === 0`);
	await stage.film.move({ x: 420, y: 700 }, ms);
}

/** The pictures the website shows, as `still-theme-<name>`: the theme, and whether Pi is light or dark. */
const PICTURES = [
	["pi", "pi", "light"],
	["neon", "neon", "dark"],
	["deep-field", "deep-field", "dark"],
	["deep-field-day", "deep-field", "light"],
	["flight-plan", "flight-plan", "light"],
] as const;

/** One moment for all of them: the clocks stand from the first picture on, and what moves is as far along in each. */
const STOPS_CLOCKS = "(() => { const now = Date.now(); Date.now = () => now; })()";
const HOLDS = "for (const each of document.getAnimations()) { each.pause(); each.currentTime = 700; }";

export const LOOKS: Readonly<Record<string, Act>> = {
	/** Themes chosen in the settings, one after the other, from Neon back to Neon; then the same grid in each. */
	async themes(stage) {
		const { film, w, page } = stage;
		// At work for as long as all of it takes.
		await loginCrew(stage, {
			reviewer: [sh("npm test -- replay:150"), "Done."],
			designer: [sh("npm test -- screen:150"), "Done."],
		});
		// A note and a cell stand with them: what else a theme colours.
		await edits(stage, async (edit, ctx) => {
			const { id: note } = await edit.addNote({ name: "What login must do", x: 0, y: 390, text: LOGIN_NOTE }, ctx);
			const { id: cell } = await edit.makeCell({ name: "Launch", hue: "violet", members: [], x: 1140, y: 390 }, ctx);
			for (const [name, role] of [
				["Quill", "Writer"],
				["Lyra", "Editor"],
			] as const) {
				await edit.addAgent({ name, role, cell }, ctx);
			}
			const nova = (await w.agent("Nova")).id;
			const boxes = [
				{ id: nova, x: 0, y: 0, ...CARD },
				{ id: note, x: 0, y: 390, ...CARD },
			];
			await edit.place({ boxes }, ctx);
			await edit.link({ a: note, b: await idOf(w, "Mika") }, ctx);
		});
		await look(stage, -20, -80, 0.78);
		const operator = await idOf(w, "Nova");
		await prompt(w, operator, "Ship passwordless login. Keep passwords working.");
		await see(stage, `${many("[data-kurowire-flow]")} === 3`);
		await says(operator, "Mika has the screen", w);
		await later(1500);
		await film.record("themes", async () => {
			await later(900);
			await atThemes(stage, 600);
			for (const id of ["deep-field", "flight-plan", "pi", "neon"]) {
				await later(1100);
				await film.click(tile(id), 450);
			}
			await later(1000);
			await leaves(stage, 500);
			await later(1200);
		});
		await page.browser.evaluate(STOPS_CLOCKS);
		for (const [name, id, scheme] of PICTURES) {
			await page.browser.colorScheme(scheme);
			await atThemes(stage, 60);
			await film.click(tile(id), 60);
			await leaves(stage, 60);
			await page.browser.evaluate("document.activeElement.blur()");
			await later(700);
			await page.browser.evaluate(HOLDS);
			await later(150);
			await film.still(`still-theme-${name}`);
		}
	},

	/** The panels: what went by, daemons, a note, the kill switch, an agent large. */
	async panels(stage) {
		const { film, w, page } = stage;
		const operator = await loginCrew(stage);
		await edits(stage, async (edit, ctx) => {
			const { id } = await edit.addNote(
				{
					name: "What login must do",
					x: 1140,
					y: 390,
					text: LOGIN_NOTE,
				},
				ctx,
			);
			await edit.place({ boxes: [{ id, x: 0, y: 590, ...CARD }] }, ctx);
			await edit.link({ a: id, b: (await w.agent("Mika")).id }, ctx);
			const daily: Rule = { kind: "weekly", days: [1, 2, 3, 4, 5], at: "09:00" };
			await edit.putDaemon(
				{ name: "Morning report", prompt: "What changed since yesterday?", to: operator, rule: daily },
				ctx,
			);
			await edit.putDaemon(
				{
					name: "Dependency watch",
					prompt: "Check for security updates.",
					to: await idOf(w, "Iris"),
					rule: { kind: "every", minutes: 360 },
				},
				ctx,
			);
			await edit.putDaemon(
				{
					name: "Friday clean-up",
					prompt: "Close what is finished.",
					to: operator,
					rule: { kind: "weekly", days: [5], at: "16:30" },
				},
				ctx,
			);
		});
		await look(stage, -40, -70, 0.7);
		await prompt(w, operator, "Ship passwordless login. Keep passwords working.");
		await see(stage, `${many("[data-kurowire-flow]")} === 3`);
		await later(700);
		await film.click("[data-kurowire-working]", 200);
		await later(600);
		await film.still("still-kill");
		await page.browser.escape();
		await says(operator, "ready to merge", w);
		await later(3200);
		await film.still("still-note");
		await key(stage, "i", "KeyI", 0, 73);
		await later(500);
		// All of the crew beside it.
		await looksFrom(stage, -30, -100, 0.57);
		await later(900);
		await film.still("still-activity");
		await key(stage, "i", "KeyI", 0, 73);
		await looksFrom(stage, -40, -70, 0.7);
		await film.click("[data-kurowire-more]", 200);
		await page.browser.evaluate(`${item("Daemons")}.click()`);
		await see(stage, `${many('[data-kurowire-dialog="daemons"]')} === 1`);
		await later(700);
		await film.still("still-daemons");
		await page.browser.escape();
		await later(400);
		await film.click(`${card("Nova")} header strong`, 200);
		await key(stage, "f", "KeyF", 0, 70);
		await see(stage, `${many("[data-kurowire-large] [data-composer-field]")} === 1`);
		await later(900);
		await film.still("still-large");
	},
};
