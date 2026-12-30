// What the phone said of itself: `node .agents/phone/trial/measured.ts [since, such as 2026-12-30T07]`
//
// A visit at a time: which phone, what its keyboard did to the page and when, and how smoothly things moved. The trial wrote
// it down (`measure.ts`), the server kept it (`serve.ts`), in ~/.cache/kurowire-phone/measured.jsonl.

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

type Said = Readonly<Record<string, unknown>> & { readonly what: string; readonly at: number };
interface View {
	readonly inner: number;
	readonly view: number;
	readonly top: number;
	readonly scroll: number;
}
interface Visit {
	readonly form: string;
	readonly began: string;
	readonly said: Said[];
}
const since = process.argv[2] ?? "";
const file = join(homedir(), ".cache/kurowire-phone/measured.jsonl");
const visits = new Map<string, Visit>();
for (const line of (await readFile(file, "utf8").catch(() => "")).split("\n")) {
	if (line === "") {
		continue;
	}
	const { when, all } = JSON.parse(line) as { when: string; all: string };
	const { visit, form, said } = JSON.parse(all) as { visit?: string; form?: string; said?: Said[] };
	if (visit === undefined || said === undefined || when < since) {
		continue;
	}
	const known = visits.get(visit);
	if (known === undefined) {
		visits.set(visit, { form: form ?? "?", began: when, said: [...said] });
	} else {
		known.said.push(...said);
	}
}
const WHERE: Readonly<Record<string, string>> = {
	alone: "a page of its own",
	radius: "inside Radius's page",
	told: "inside Radius's page, told of the keyboard",
	handover: "a box that hands its caret over",
};
const pair = (value: unknown) => (Array.isArray(value) ? value.join(" × ") : String(value));
/** What a page sees of itself: `662` as it is, `409 of 662, moved 253` with something in the way. */
const seen = ({ inner, view, top, scroll }: View) =>
	`${view === inner ? inner : `${view} of ${inner}`}${top ? `, moved ${top}` : ""}${scroll ? `, scrolled ${scroll}` : ""}`;

for (const [id, { form, began, said }] of visits) {
	const device = said.find(({ what }) => what === "device");
	console.log(`\n${began.slice(0, 19).replace("T", " ")}  ${WHERE[form] ?? form}  (${id})`);
	if (device !== undefined) {
		const system = /\(([^)]*)\)/u.exec(String(device.agent))?.[1] ?? "";
		const engine = String(device.agent)
			.split(" ")
			.filter((word) => /^(?:Version|Chrome|CriOS|FxiOS|Brave|Mobile|Safari)\//u.test(word))
			.join(" ");
		console.log(`  ${system}  ${engine}`);
		console.log(
			`  page ${pair(device.inner)}, screen ${pair(device.screen)}, ${device.ratio} dots, safe ${pair(device.safe)}${device.installed ? ", from the home screen" : ""}`,
		);
	}
	/** Where everything stood, as it was noted last. */
	let last: Said | undefined;
	const stood = (one: Said, when: string) => {
		const around = one.around as View | undefined;
		const over = Number(one.over);
		const box =
			one.foot === null || one.foot === undefined
				? ""
				: `; the box ends at ${one.foot}, ${over < 0 ? `COVERED by ${-over}` : `${over} over the keyboard`}`;
		console.log(
			`    ${when.padStart(8)}  sees ${seen(one as unknown as View)}${around === undefined ? "" : `; around ${seen(around)}`}${box}${one.gone ? `; ${one.gone} gone above` : ""}`,
		);
	};
	const end = () => {
		if (last !== undefined) {
			stood(last, "in the end");
		}
		last = undefined;
	};
	let isFirst = true;
	for (const one of said) {
		if (one.what === "focus" || one.what === "blur") {
			end();
			isFirst = true;
			console.log(
				one.what === "focus"
					? `  writes (${one.kind}, ${one.letters}), expects a keyboard of ${one.expected}`
					: `  stops writing (${one.kind})`,
			);
		} else if (one.what === "told") {
			console.log(
				`    ${`${one.after} ms`.padStart(8)}  ${one.who === "around" ? "the page around is" : "this page is"} told by "${one.by}": ${seen(one as unknown as View)}`,
			);
		} else if (one.what === "room") {
			if (isFirst) {
				stood(one, `${one.after} ms`);
			}
			last = isFirst ? undefined : one;
			isFirst = false;
		}
	}
	end();
	const moved = said.filter(({ what }) => what === "moved");
	for (const of of new Set(moved.map((one) => String(one.of)))) {
		const all = moved.filter((one) => one.of === of);
		const sum = (key: string) => all.reduce((total, one) => total + Number(one[key]), 0);
		console.log(
			`  ${of}: ${all.length} times, ${sum("late")} of ${sum("pictures")} pictures late, slowest ${Math.max(...all.map((one) => Number(one.slowest)))} ms`,
		);
	}
	for (const { how, kept, took, stayed, wasUp, heights } of said.filter(({ what }) => what === "handover")) {
		const keyboard = wasUp ? (stayed ? "stayed" : "DIDN'T STAY") : "wasn't up";
		console.log(
			`  the other box took the caret ${how}: ${took ? "it has it" : "it DOESN'T HAVE it"}, the keyboard ${keyboard}${kept ? "" : "; Send had taken the caret away before"} (${(heights as number[][]).map(([at, height]) => `${at} ms ${height}`).join(", ")})`,
		);
	}
	for (const { asked, answer, more, line } of said.filter(({ what }) => what === "check")) {
		console.log(
			asked === "free"
				? `  "Do you see all of the box?" ${answer}, with ${8 + Number(line) + Number(more)} px under it (8, a line of ${line}, and ${more} more)`
				: `  "A thin line with an address above the keyboard?" ${answer}`,
		);
	}
	for (const { hint, how } of said.filter(({ what }) => what === "hint")) {
		const HOW: Readonly<Record<string, string>> = { comes: "is shown", seen: "was seen to its end", done: "is done by the person" };
		console.log(`  hint "${hint}" ${HOW[String(how)] ?? how}`);
	}
	const backs = said.filter(({ what }) => what === "back");
	if (backs.length > 0) {
		console.log(
			`  the phone's own way back: ${backs.length} times, ${backs.filter(({ isSeen }) => isSeen === true).length} of them shown by the phone itself`,
		);
	}
	const touches = said.filter(({ what }) => what === "touch").map((one) => Number(one.screen) - Number(one.client));
	if (touches.length > 0) {
		console.log(`  between where a finger is on the screen and on the page: ${[...new Set(touches)].join(", ")}`);
	}
}
console.log(visits.size === 0 ? "\nNo phone was here yet." : "");
