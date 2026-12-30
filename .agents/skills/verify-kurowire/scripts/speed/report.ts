// What was measured, as tables one can read and lay beside those of another version.
import type { Act, Opened } from "./acts.ts";
import type { Went } from "./wire.ts";

/** How the page's memory stands, all that nobody holds let go first. */
export interface Holds {
	readonly nodes: number;
	readonly listeners: number;
	readonly heap: number;
	/** All the page's process takes, in MB. */
	readonly process: number;
}

/** What was measured of one grid on one device. */
export interface Numbers {
	readonly agents: number;
	readonly device: string;
	/** The commit it is of. */
	readonly of: string;
	/** How busy the machine was as it began: how many processes wanted a processor in the last minute. */
	readonly load: number;
	/** Opened from nothing, the whole sector in view; and opened anew where one read. */
	readonly far?: Opened;
	readonly near?: Opened;
	readonly acts?: readonly Act[];
	/** Times in milliseconds, by what they are of. */
	readonly times?: Readonly<Record<string, number>>;
	/** What share of its time the page is busy while nobody touches it. */
	readonly rest?: Readonly<Record<string, number>>;
	readonly holds?: Readonly<Record<string, Holds>>;
	readonly wire?: Readonly<Record<string, Went>>;
	/** How many objects of Pi's and Kurowire's the page holds, by their names. */
	readonly held?: Readonly<Record<string, Readonly<Record<string, number>>>>;
	/** What it sets off that one agent is told something and answers, while all others rest. */
	readonly change?: Readonly<Record<string, number>>;
	readonly errors?: readonly string[];
}

const ms = (value: number): string => {
	if (!Number.isFinite(value)) {
		return Number.isNaN(value) ? "" : "never";
	}
	return value < 10 ? value.toFixed(1) : String(Math.round(value));
};
const part = (value: number): string => `${Math.round(value * 100)}%`;
const kilo = (bytes: number): string =>
	bytes < 1e6 ? `${Math.round(bytes / 1000)} kB` : `${(bytes / 1e6).toFixed(1)} MB`;

const table = (head: readonly string[], rows: readonly (readonly string[])[]): string =>
	[head, head.map((_, at) => (at === 0 ? "---" : "---:")), ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");

const openedRow = (name: string, all: Opened): readonly string[] => [
	name,
	...[all.page, all.first, all.cards, all.shown, all.usable, all.blocked].map(ms),
	`${all.count}, ${all.conversations}`,
];

const listed = <T>(head: readonly string[], all: Readonly<Record<string, T>>, row: (value: T) => readonly string[]) =>
	Object.keys(all).length === 0
		? []
		: [
				table(
					head,
					Object.entries(all).map(([name, value]) => [name, ...row(value)]),
				),
			];

function one(numbers: Numbers): string {
	const {
		agents,
		device,
		of,
		load,
		far,
		near,
		acts = [],
		times = {},
		rest = {},
		holds = {},
		wire = {},
		held = {},
	} = numbers;
	const { change = {}, errors = [] } = numbers;
	const kinds = [...new Set(Object.values(held).flatMap((each) => Object.keys(each)))];
	const places = Object.keys(held);
	const openings = [
		...(far === undefined ? [] : [openedRow("from nothing, all in view", far)]),
		...(near === undefined ? [] : [openedRow("anew, where one read", near)]),
	];
	return [
		`## ${agents} agents, ${device}, ${of}`,
		`Load as it began: ${load.toFixed(1)}.${errors.length === 0 ? "" : ` Errors: ${errors.join(" / ")}`}`,
		...(openings.length === 0
			? []
			: [
					table(
						[
							"Opening, ms",
							"Pi's page",
							"first card",
							"all cards",
							"conversations",
							"usable",
							"held up",
							"cards, conversations",
						],
						openings,
					),
				]),
		...(acts.length === 0 ? [] : [pictures(acts)]),
		...listed(["Until it is seen", "ms"], times, (value) => [ms(value)]),
		...listed(["Untouched", "busy"], rest, (value) => [part(value)]),
		...listed(["Memory", "nodes", "listeners", "script, MB", "process, MB"], holds, (each) => [
			String(each.nodes),
			String(each.listeners),
			ms(each.heap),
			ms(each.process),
		]),
		...listed(["Over the wire", "to the page", "messages", "from it", "messages", "most of it"], wire, (each) => [
			kilo(each.toBytes),
			String(each.to),
			kilo(each.fromBytes),
			String(each.from),
			Object.entries(each.of)
				.slice(0, 3)
				.map(([name, bytes]) => `${name} ${kilo(bytes)}`)
				.join(", "),
		]),
		...listed(["One agent answers", ""], change, (value) => [ms(value)]),
		...(kinds.length === 0
			? []
			: [
					table(
						["Held by the page", ...places],
						kinds.map((kind) => [`\`${kind}\``, ...places.map((place) => String(held[place]?.[kind] ?? 0))]),
					),
				]),
	].join("\n\n");
}

const pictures = (acts: readonly Act[]): string =>
	table(
		[
			"Pictures",
			"half",
			"95 of 100",
			"longest",
			"in time",
			"a second",
			"longest without",
			"script",
			"style",
			"layout",
		],
		acts.map((act) => [
			act.name,
			ms(act.half),
			ms(act.most),
			ms(act.longest),
			part(act.inTime),
			ms(act.perSecond),
			ms(act.stood),
			ms(act.script),
			ms(act.style),
			ms(act.layout),
		]),
	);

export const reportOf = (all: readonly Numbers[]): string => `${all.map(one).join("\n\n")}\n`;
