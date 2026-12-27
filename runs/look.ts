// What still runs on a machine of what agents started: asked with `ps`, by the marks their commands left (`marks.ts`), and
// told apart here. Where there is no mark nothing is asked, so a look at nothing costs a folder's listing.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { DAY, SECOND } from "../time.ts";

/** Where a command that goes on has its mark, a file named by whose it is, and the variable it hands down. */
export const MARKS = "~/.cache/kurowire/runs";
export const MARK = "KUROWIRE_RUN";

/** How long before its mark a process may say it began: `ps` counts whole seconds. */
const SLACK = 3;
/** The most letters of a command that are read. */
const ARGS = 4000;

/**
 * Says the time, each mark (`M name group since`), each process that has the mark in its environment (`E number name`,
 * only with `$1`), and the processes of all those, with what the numbers in `$2` started (`P number parent group elapsed command`).
 * A mark whose group is gone is taken away. macOS shows the environment of what isn't its own; Linux has files for it.
 */
export const LOOK = `echo "T $(date +%s)"
groups=
if cd ${MARKS} 2>/dev/null; then
	for f in *-*-*-*-*.*; do
		p= t=; read p t 2>/dev/null <"$f"
		[ -n "$p" ] || continue
		if kill -0 -- "-$p" 2>/dev/null; then echo "M $f $p $t"; groups="$groups $p"; else rm -f "$f"; fi
	done
fi
pids=
if [ -n "$1" ]; then
	if [ -d /proc/self ]; then
		all=$(grep -aos '${MARK}=[0-9a-z.-]*' /proc/[0-9]*/environ | sed -n 's,^/proc/\\([0-9]*\\)/environ:${MARK}=,\\1 ,p')
	else
		all=$(ps -AwwEo pid=,command= | sed -n 's/^ *\\([0-9]*\\) .* ${MARK}=\\([0-9a-f-]\\{36\\}\\.[0-9a-z]*\\).*/\\1 \\2/p')
	fi
	[ -n "$all" ] && echo "$all" | sed 's/^/E /'
	pids=$(echo "$all" | cut -d' ' -f1 | tr '\\n' ' ')
fi
[ -n "$groups$pids$2$3" ] || exit 0
ps -Awwo pid=,ppid=,pgid=,etime=,args= | awk -v g="$groups" -v e="$pids $3" -v s="$2" '
	BEGIN { n = split(g, a, " "); for (i = 1; i <= n; i++) G[a[i]] = 1
		n = split(e, a, " "); for (i = 1; i <= n; i++) E[a[i]] = 1
		n = split(s, a, " "); for (i = 1; i <= n; i++) S[a[i]] = 1 }
	($3 in G) || ($1 in E) || ($2 in S) { print "P " substr($0, 1, ${ARGS}) }'
exit 0`;

export interface Process {
	readonly pid: number;
	readonly parent: number;
	readonly group: number;
	/** When it began, on this clock. */
	readonly at: number;
	readonly args: string;
}
/** What a command of an agent's left running, or what runs in one of Pi's terminals. */
export interface Found {
	readonly id: string;
	readonly session: SessionId;
	/** What runs, the one that began it first. */
	readonly processes: readonly [Process, ...Process[]];
	readonly terminal: string;
}
export interface Seen {
	readonly found: readonly Found[];
	/** The commands that are under way still: their agent is at them. */
	readonly under: ReadonlySet<string>;
}
/** One of Pi's terminals: the shell in it, and what it is called. */
export interface Window {
	readonly id: string;
	readonly session: SessionId;
	readonly pid: number;
	readonly name: string;
}

const NONE = { known: new Map<string, readonly number[]>(), before: 0 };
const LINE = /^P\s*(?<pid>\d+)\s+(?<parent>\d+)\s+(?<group>\d+)\s+(?<elapsed>[\d:-]+)\s+(?<args>.*)$/u;
const ofMark = (mark: string) => mark.slice(0, mark.indexOf(".")) as SessionId;

/** Seconds a minute has, and minutes an hour. */
const PER = 60;
/** `1-02:03:04` in milliseconds. */
export function elapsed(words: string): number {
	const [clock = "", days = "0"] = words.split("-").toReversed();
	const seconds = clock.split(":").reduce((sum, part) => sum * PER + Number(part), 0);
	return Number(days) * DAY + seconds * SECOND;
}

/**
 * What `said`, the answer to `LOOK`, comes to at `now`. `windows`: Pi's terminals there; `known`: the processes each run
 * had at the look before, at `before`: the environment isn't read each time.
 */
export function seenIn(
	said: string,
	now: number,
	windows: readonly Window[] = [],
	{ known, before }: { readonly known: ReadonlyMap<string, readonly number[]>; readonly before: number } = NONE,
): Seen {
	const lines = said.split("\n");
	const words = (letter: string) => lines.flatMap((line) => (line.startsWith(`${letter} `) ? [line.split(" ")] : []));
	const all = lines.flatMap((line): Process[] => {
		const at = LINE.exec(line)?.groups;
		return at === undefined || at.args?.endsWith("<defunct>") === true
			? []
			: [
					{
						pid: Number(at.pid),
						parent: Number(at.parent),
						group: Number(at.group),
						at: now - elapsed(at.elapsed ?? ""),
						args: at.args ?? "",
					},
				];
	});
	const clock = Number(words("T")[0]?.[1] ?? 0) * SECOND;
	const under = new Set<string>();
	const by = new Map<string, Process[]>();
	const add = (id: string, those: readonly Process[]) => by.set(id, [...new Set([...(by.get(id) ?? []), ...those])]);
	for (const [, mark = "", group = "", since = ""] of words("M")) {
		const those = all.filter((one) => one.group === Number(group));
		const shell = those.find(({ pid }) => pid === Number(group));
		// Its shell has a parent: Pi waits for it. Without one, Pi was ended in the middle of it.
		if (shell !== undefined && shell.parent !== 1) {
			under.add(mark);
			continue;
		}
		// The number was free again and is another's now.
		const settled = since === "" ? Number.POSITIVE_INFINITY : now - (clock - Number(since) * SECOND) + SLACK * SECOND;
		if (those.some(({ at }) => at <= settled)) {
			add(mark, those);
		}
	}
	const inherited = words("E").map(([, pid = "", mark = ""]) => ({ mark, pid: Number(pid) }));
	const last = [...known].flatMap(([mark, pids]) => pids.map((pid) => ({ mark, pid, by: before + SLACK * SECOND })));
	for (const { mark, pid, by: latest } of [...inherited.map((one) => ({ ...one, by: now })), ...last]) {
		const those = under.has(mark) ? [] : all.filter((one) => one.pid === pid && one.at <= latest);
		if (those.length > 0) {
			add(mark, those);
		}
	}
	return {
		under,
		found: [
			...[...by].flatMap(([mark, those]) => foundAs(mark, ofMark(mark), those, "")),
			...windows.flatMap(({ id, session, pid, name }) =>
				all
					.filter(({ parent }) => parent === pid)
					.flatMap((one) => foundAs(`${id}.${one.pid}`, session, [one], name)),
			),
		],
	};
}

/** What was started comes first, then what that started. */
function foundAs(id: string, session: SessionId, those: readonly Process[], terminal: string): Found[] {
	const isChild = ({ parent }: Process) => those.some(({ pid }) => pid === parent);
	const [first, ...rest] = those.toSorted(
		(a, b) => Number(isChild(a)) - Number(isChild(b)) || a.at - b.at || a.pid - b.pid,
	);
	return first === undefined ? [] : [{ id, session, processes: [first, ...rest], terminal }];
}

/**
 * Where the processes `$@` work and write to, each as `number folder file`, tab between them; `file` empty where it is
 * none that can be read.
 */
export const WHERE = `for p; do
	if [ -d /proc/self ]; then d=$(readlink "/proc/$p/cwd"); f=$(readlink "/proc/$p/fd/1")
	else
		o=$(lsof -a -p "$p" -d cwd,1 -Ffn 2>/dev/null)
		d=$(echo "$o" | sed -n '/^fcwd/{n;s/^n//p;}'); f=$(echo "$o" | sed -n '/^f1$/{n;s/^n//p;}')
	fi
	[ -f "$f" ] || f=
	printf '%s\\t%s\\t%s\\n' "$p" "$d" "$f"
done`;

/** The last `$1` letters of each file after it, each after a line that says which one of them it is. */
export const TAILS = `m=$1; shift; n=0; for f; do echo "=== kurowire $n"; tail -c "$m" "$f" 2>/dev/null; echo; n=$((n+1)); done`;

/** What a terminal does with letters, colours for one, and what it is told besides. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: those are what is looked for.
const CONTROL = /\u001b\[[\d;?]*[a-zA-Z]|\u001b\][^\u0007]*\u0007|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu;

/** The lines of `text`, as one reads them: of one written over itself, what stood there last. */
export const linesOf = (text: string): readonly string[] =>
	text
		.replaceAll(CONTROL, "")
		.split("\n")
		.map((line) => line.trimEnd().split("\r").at(-1) ?? "")
		.filter((line) => line.trim() !== "");

const EACH = /^=== kurowire \d+\n/mu;
/** What `said`, the answer to `TAILS`, has of each file. */
export const tailsIn = (said: string): readonly string[] =>
	said
		.split(EACH)
		.slice(1)
		.map((text) => text.slice(0, -1));
