// All that runs in the background, of some agents or of the whole grid: each whole, with where it works and what it wrote
// last, and what one can do about it. What ended in the last day stands below.

import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Does } from "../action-icons.tsx";
import dialogs from "../dialogs/dialogs.module.css";
import { Frame, Refusal, useCalls } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { Sign } from "../parts/sign.tsx";
import { usePhone } from "../phone/form.ts";
import { nameIn, type RunBook } from "./book.ts";
import { RunSign, RunTime } from "./line.tsx";
import styles from "./runs.module.css";
import type { Run, RunWords } from "./shape.ts";

export function RunsDialog({
	of,
	onClose,
}: {
	/** Whose; left out: everybody's. */
	readonly of?: readonly SessionId[] | undefined;
	readonly onClose: () => void;
}) {
	const { data, book } = useKurowire();
	useSyncExternalStore(book.subscribe, () => book.version);
	const all = data.runs.filter(({ session }) => of?.includes(session) ?? true);
	const going = all.filter(({ state }) => state === "running");
	const over = all.filter(({ state }) => state !== "running");
	return (
		<Frame name="runs" onClose={onClose} title="In the background">
			<div className={dialogs.form}>
				{going.length === 0 ? (
					<p className={shared.muted}>Nothing runs without its agent now.</p>
				) : (
					<ul className={styles.list}>
						{going.map((run) => (
							<Row key={run.id} run={run} />
						))}
					</ul>
				)}
				{over.length === 0 ? null : (
					<>
						<h3>Ended in the last day</h3>
						<ul className={styles.list}>
							{over.map((run) => (
								<Row key={run.id} run={run} />
							))}
						</ul>
					</>
				)}
			</div>
		</Frame>
	);
}

/** How often what it writes is read again while one looks. */
const AGAIN = 3000;

/** The last lines run `id` wrote, read while they are shown. */
export function useOutput(book: RunBook, id: string, shown: boolean, goesOn: boolean): string | undefined {
	const [text, setText] = useState<string>();
	useEffect(() => {
		if (!shown) {
			return;
		}
		let isOver = false;
		const look = async () => {
			const said = await book.lastOf(id);
			if (!isOver && said !== undefined) {
				setText(said);
			}
		};
		void look();
		const timer = goesOn ? setInterval(() => void look(), AGAIN) : undefined;
		return () => {
			isOver = true;
			clearInterval(timer);
		};
	}, [book, id, shown, goesOn]);
	return text;
}

/** What one does with a run: ends it, or leaves it out of the count. */
export function useRunWays({ id, hidden }: Run) {
	const { pending, error, run: call } = useCalls();
	return {
		pending,
		error,
		stop: () => void call((edit, ctx) => edit.stopRuns({ ids: [id] }, ctx), { stay: true }),
		count: () => void call((edit, ctx) => edit.hideRun({ id, hidden: !hidden }, ctx), { stay: true }),
	};
}

function Row({ run }: { readonly run: Run }) {
	const { data, book, mayEdit } = useKurowire();
	const { pending, error, stop, count } = useRunWays(run);
	const [asks, setAsks] = useState(false);
	const { id, session, state, hidden } = run;
	const words = book.of(id);
	const goesOn = state === "running";
	const [unfolded, setUnfolded] = useState(goesOn);
	const output = useOutput(book, id, unfolded && words !== undefined && words.log !== "", goesOn);
	const name = nameIn(book, id);
	const agent = data.agents.find((each) => each.id === session)?.name ?? "an agent no longer here";
	return (
		<li data-kurowire-run-row={name} data-state={state}>
			<div className={styles.head}>
				<RunSign state={state} />
				<button
					aria-expanded={unfolded}
					className={shared.textButton}
					onClick={() => setUnfolded(!unfolded)}
					type="button"
				>
					{name}
				</button>
				<RunTime run={run} />
				<span className={styles.whose}>of {agent}</span>
				{mayEdit && goesOn ? (
					<span className={styles.does}>
						<Sign
							Icon={hidden ? Does.Count : Does.DontCount}
							label={hidden ? "Count it again" : "Don't count it"}
							of={name}
							onClick={count}
						/>
						<Sign ends={true} Icon={Does.Stop} label="Stop…" of={name} onClick={() => setAsks(true)} />
					</span>
				) : null}
			</div>
			{asks && goesOn ? (
				<div className={styles.sure}>
					<span>Stop {name}? It ends in the middle of what it does, with all it started.</span>
					<span className={styles.does}>
						<Button hierarchy="tertiary" onClick={() => setAsks(false)}>
							Cancel
						</Button>
						<Button
							data-kurowire-stop-run=""
							iconStart={<Does.Stop />}
							hierarchy="primary"
							onClick={stop}
							pending={pending}
							semantic="negative"
						>
							Stop it
						</Button>
					</span>
				</div>
			) : null}
			<Refusal error={error} />
			{unfolded ? <About output={output} words={words} /> : null}
		</li>
	);
}

/** Its command, where it works, and what it wrote last. */
export function About({
	words,
	output,
}: {
	readonly words: RunWords | undefined;
	readonly output: string | undefined;
}) {
	const isPhone = usePhone();
	if (words === undefined) {
		return <p className={shared.muted}>What it is stands in its agent's conversation, which isn't open to you.</p>;
	}
	const { command, log, terminal } = words;
	// All of a path takes three lines on a phone, and one knows a folder by its last name.
	const [folder, file] = isPhone ? [nameOf(words.folder), nameOf(log)] : [words.folder, log];
	return (
		<>
			<pre className={styles.command}>{command}</pre>
			<span className={styles.where}>
				{[
					folder === "" ? "" : `In ${folder}`,
					terminal === "" ? "" : `in ${terminal}, one of its session's terminals`,
				]
					.filter((part) => part !== "")
					.join(", ")}
			</span>
			{log === "" && terminal === "" ? (
				<span className={styles.where}>What it writes goes nowhere one can read.</span>
			) : null}
			{log === "" ? null : (
				<>
					<span className={styles.where}>The end of {file}</span>
					<pre className={styles.output} data-kurowire-run-output="">
						{output === "" ? "Nothing yet." : (output ?? "…")}
					</pre>
				</>
			)}
		</>
	);
}

/** The last name of a path. */
const nameOf = (path: string): string => path.split("/").findLast((part) => part !== "") ?? path;
