// Marks what an agent on a grid starts, so that what is left of a command can be told to be that agent's once the command
// itself is over (`look.ts`). Each command Pi runs has a process group of its own, named by its shell's number, and what
// goes on behind it (`nohup`, `&`) stays in that group: the number is written down as it starts. What leaves the group
// (`setsid`, a detached child) has the mark in its environment. Neither shows in the conversation.

import { BACKGROUND_CONTEXT, contribute, sleep, untilAborted } from "@earendil-works/pi-roam/v1";
import { type ExecutionEnv, GenerationTask, hook, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { type MachineEnvironment, MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { newId } from "../deliver.ts";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost, Root } from "../root.ts";
import { MARK, MARKS } from "./look.ts";

type Exec = ExecutionEnv["exec"];
type EnvOf = MachineEnvironment["env"];

/** Pi's own way to an environment, kept on the one that marks: one that is marked already isn't marked twice. */
const OWN = Symbol.for("kurowire.own-env");
type Marking = EnvOf & { [OWN]?: EnvOf };

/** Written on one line before the command, so the lines of its errors stay as they are. */
const before = (mark: string) => `{ [ -d ${MARKS} ] || mkdir -p ${MARKS}; echo $$ >${MARKS}/${mark}; } 2>/dev/null; `;

/**
 * The command is over: its mark goes, unless something of it runs on. Then it says since when, and what it began itself, by
 * their numbers: whatever those begin is something else. No `--` before a group's number, here or elsewhere: the shell of
 * Debian and Ubuntu takes that for a number too.
 */
const AFTER = `f=${MARKS}/$1; read p <"$f" || exit 0
if kill -0 "-$p"; then
	own=$(ps -Ao pid=,ppid=,pgid= | awk -v g="$p" '$3 == g { up[$1] = $2 } END { for (i in up) if (!(up[i] in up)) print i }')
	echo "$p $(date +%s)" $own >"$f"; echo left; else rm -f "$f"; fi`;

interface Marks {
	/** The session this worker is of, while it is on a grid. */
	readonly session: () => string | undefined;
	/** A command of its left something that runs on. */
	readonly onLeft: (root: Root) => Promise<void>;
}
/** How long after its command something runs on before it is told of. */
const SETTLED = 2000;
/** Nobody waits for any of that, and nothing that goes wrong in it may end the session's worker. */
const nothing = () => undefined;

/** Whether the command of `mark`, which is over, left something. */
async function settle(exec: Exec, mark: string): Promise<boolean> {
	let said = "";
	const onOutput = (text: string) => {
		said += text;
	};
	await exec(["sh", "-c", AFTER, "sh", mark], { timeout: 10, onOutput }, BACKGROUND_CONTEXT);
	return said.includes("left");
}

/** `env`, whose commands leave a mark of `session`'s. */
function marked(env: ExecutionEnv, session: Marks["session"], onLeft: () => void): ExecutionEnv {
	const exec: Exec = env.exec.bind(env);
	env.exec = async (command, options, context) => {
		const id = session();
		if (id === undefined || typeof command !== "string") {
			return exec(command, options, context);
		}
		const mark = `${id}.${newId()}`;
		const done = await exec(before(mark) + command, { ...options, env: { ...options?.env, [MARK]: mark } }, context);
		// Nobody waits for that, and a command that was stopped has ended its context.
		settle(exec, mark).then((left) => (left ? onLeft() : undefined), nothing);
		return done;
	};
	return env;
}

/** Marks them from now on. Its hook has a look taken as the agent ends its turn, for what left its command's group. */
export function markRuns(host: PluginHost, { session, onLeft }: Marks) {
	let hasRun = false;
	let tell: (() => Promise<void>) | undefined;
	contribute(host, kurowirePlugin.id("marks"), (self) => {
		const envs = self.registry(MachineEnvs);
		const runtime = self.registry(WorkerRuntime);
		tell = async () => {
			await sleep(SETTLED, BACKGROUND_CONTEXT);
			await runtime.value.host.root(onLeft, BACKGROUND_CONTEXT);
		};
		const whose = () => {
			const id = session();
			hasRun ||= id !== undefined;
			return id;
		};
		const onLeftBehind = () => void tell?.().catch(nothing);
		self.onLive(async (ctx) => {
			const mine = new Map<MachineEnvironment, EnvOf>();
			const markOne = (entry: MachineEnvironment) => {
				const own = (entry.env as Marking)[OWN] ?? entry.env;
				const env: Marking = async (...asked) => marked(await own.apply(entry, asked), whose, onLeftBehind);
				env[OWN] = own;
				entry.env = env;
				mine.set(entry, env);
			};
			const mark = () => {
				for (const entry of envs.value.values()) {
					if (mine.get(entry) !== entry.env) {
						markOne(entry);
					}
				}
			};
			const watch = await envs.watch(ctx);
			try {
				mark();
				watch.start(async () => mark());
				await untilAborted(ctx);
			} finally {
				for (const [entry, env] of mine) {
					// Not where a newer one took over.
					if (entry.env === env) {
						entry.env = (env as Marking)[OWN] ?? entry.env;
					}
				}
				await watch.stop();
			}
		});
	});
	return hook(GenerationTask, {
		onRunEnd: async () => {
			if (hasRun) {
				hasRun = false;
				await tell?.().catch(nothing);
			}
		},
	});
}
