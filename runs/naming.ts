// What a command is called: the script's or the program's name, as one would say it, never its whole line. Pure.

import { shortened } from "../words.ts";
import { MARKS } from "./look.ts";

/** What the mark puts before a command (`marks.ts`): it isn't its agent's. */
const isMark = (line: string) => line.indexOf(`${MARKS}/`) !== -1;
const END = "} 2>/dev/null; ";
/** A shell that was handed its command as one text. */
const HANDED = /^(?:\S*\/)?(?:ba|z|da)?sh (?:-\w+ )*-\w*c /u;

/** `args`, as `ps` has them, the way its agent wrote it. */
export function commandOf(args: string): string {
	const text = args.replace(HANDED, "");
	return (isMark(text) && text.includes(END) ? text.slice(text.indexOf(END) + END.length) : text).trim();
}

/** What only starts something else. */
const STARTS = new Set(
	"nohup setsid env exec time command caffeinate nice sudo stdbuf unbuffer npx bunx xargs timeout gtimeout".split(" "),
);
/** What runs a script. */
const RUNS = new Set(
	"bash sh zsh dash fish node bun deno python python3 ruby perl php tsx ts-node uv poetry".split(" "),
);
/** After these comes what is loaded before the script. */
const LOADS = new Set("--import --require -r --loader --env-file --config -c -W".split(" "));
const MOST = 40;
/** How many words beside the first say what it does. */
const BESIDE = 2;

const PLAIN = /^(?!-)[\w@.:-]+$/u;
const SETTING = /^\w+=/u;
/** What a starter is told: `-n`, `60`, `10m`. */
const TOLD = /^(?:-|[\d.]+[smh]?$)/u;
const QUOTES = /["'`()]/gu;
const SPACE = /\s+/u;
const CONTINUED = /\\\n/gu;
/** A folder every Mac has, with a space in its name, that programs are in. */
const SPACED = /\/Application Support\//gu;
/** Between one command and the next. An `&` of `>&` or `2>&1` is none. */
const NEXT = /\n|;|&&|\|\||(?<![>&\d])&(?![>&\d])/u;
/** What stands before a command in a loop or a group. */
const OPENS = /^[\s({]+|^(?:do|then|while|for|if|until)\s+/gu;
/** The words that lead somewhere, or put things right first: `cd here`, `. file`, `export A=1`. */
const LEADS = /^(?:cd|export|source|\.|set|sleep|echo|mkdir|rm|test|\[|:|true|done|fi|umask|ulimit)(?:\s|$)/u;

const fileOf = (path: string) => path.split("/").findLast((part) => part !== "") ?? path;

/** The words of the first command in `command` that does something. */
function wordsOf(command: string): readonly string[] {
	const steps = command
		.replaceAll(CONTINUED, " ")
		.replaceAll(SPACED, "/")
		.split(NEXT)
		.map((step) => step.trim().replaceAll(OPENS, "").trim())
		.filter((step) => step !== "" && !step.startsWith("#"));
	const first =
		steps.find((step) => !LEADS.test(step)) ?? steps.find((step) => step.startsWith("sleep")) ?? steps[0] ?? "";
	return first.split(SPACE).map((word) => word.replaceAll(QUOTES, ""));
}

/** `words` past what only starts the command, and what that is told: `timeout 60`, `-n 10`, `A=1`. */
function startedIn(words: readonly string[]): readonly string[] {
	let isStarted = false;
	const at = words.findIndex((word) => {
		const starts = STARTS.has(fileOf(word));
		isStarted ||= starts;
		return !(starts || SETTING.test(word) || (isStarted && TOLD.test(word)));
	});
	return at === -1 ? words : words.slice(at);
}

/** What `command` is called: its script or program, and the first plain words it is given. */
export function nameOf(command: string): string {
	const [first = "", ...rest] = startedIn(wordsOf(command));
	const program = fileOf(first);
	const script = RUNS.has(program)
		? rest.findIndex((word, at) => word !== "" && !word.startsWith("-") && !LOADS.has(rest[at - 1] ?? ""))
		: -1;
	const [name, more] = script === -1 ? [program, rest] : [fileOf(rest[script] ?? ""), rest.slice(script + 1)];
	const end = more.findIndex((word) => !PLAIN.test(word));
	const said = [name, ...more.slice(0, Math.min(BESIDE, end === -1 ? BESIDE : end))].join(" ");
	return shortened(said || command, MOST);
}
