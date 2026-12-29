// A sector whose work goes into the project's branch.

import { Button, Field, Input } from "@earendil-works/elanor-react";
import { useEffect, useState } from "react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { RunEnds, useEndRuns } from "../runs/ends.tsx";
import { CORE, type GitState, type Sector } from "../shapes.ts";
import { useStatuses } from "../stores/statuses.ts";
import { counted, plainWords } from "../words.ts";
import { Over } from "./ask.tsx";
import styles from "./dialogs.module.css";
import { LeaveEnds, NotesEnd, namesOf, wordsFor } from "./ends.tsx";
import { Actions, Frame, Submit, Toggle, useCalls } from "./frame.tsx";

/** How often the sectors' git state is read again while a dialog about it is open. */
const FRESH = 3000;
/** The most files that are listed by name. */
const LISTED = 8;

/**
 * Reads the sectors' git state again as a dialog about it opens, and while it is: files change outside Pi too. Whether it
 * was read since: what was known before may be old by now, and nothing is done on that.
 */
export function useFreshGit(): boolean {
	const { acts } = useKurowire();
	const [isFresh, setFresh] = useState(false);
	useEffect(() => {
		let isOver = false;
		const look = async () => {
			if ((await acts.look()) && !isOver) {
				setFresh(true);
			}
		};
		void look();
		const timer = setInterval(() => void look(), FRESH);
		return () => {
			isOver = true;
			clearInterval(timer);
		};
	}, [acts]);
	return isFresh;
}

/** What of a sector's git state is worth saying, in a few words each. */
function factsOf(state: GitState | undefined, into: string): string[] {
	if (state === undefined) {
		return ["no commits yet"];
	}
	const { added, ahead, behind, merged, removed } = state;
	if (merged !== null) {
		return [`everything in it is in ${into} already`];
	}
	return [
		ahead > 0 ? counted(ahead, "commit") : "no commits yet",
		`+${added} −${removed} lines`,
		...(behind > 0 ? [`${behind} behind ${into}`] : []),
	];
}

const isReady = (state: GitState | undefined): boolean =>
	state !== undefined && state.ahead > 0 && state.dirty === 0 && state.conflicts.length === 0;

export function MergeDialog({ sector: id, onClose }: { readonly sector: string; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const isFresh = useFreshGit();
	const now = data.sectors.find((each) => each.id === id);
	const [asked] = useState(now);
	const sector = now ?? asked;
	return sector === undefined ? null : (
		<Merge isFresh={isFresh} isThere={now !== undefined} onClose={onClose} sector={sector} />
	);
}

function Merge({
	sector,
	isThere,
	isFresh,
	onClose,
}: {
	readonly sector: Sector;
	/** Whether it is open still. */
	readonly isThere: boolean;
	/** Whether git was read since this was asked. */
	readonly isFresh: boolean;
	readonly onClose: () => void;
}) {
	const { acts, git } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const { id, name, branch } = sector;
	const state = git.get(id);
	const into = state?.base ?? "the project's branch";
	const [written, setMessage] = useState("");
	const [squash, setSquash] = useState(false);
	const [close, setClose] = useState(true);
	const message = written.trim();
	const { data } = useKurowire();
	const ids = data.agents.filter((agent) => agent.sector === id).map((agent) => agent.id);
	const [wanted, setWanted] = useState<boolean>();
	// Closed, its folder goes: what runs there would go on without.
	const also = wanted ?? close;
	const endRuns = useEndRuns(ids);
	const merge = () =>
		run(
			async (edit, ctx) => {
				await (also ? endRuns(edit, ctx) : undefined);
				const { closed } = await edit.mergeSector(
					{ id, squash, close, ...(message === "" ? {} : { message }) },
					ctx,
				);
				if (closed) {
					acts.show(CORE);
				} else {
					await acts.look();
				}
			},
			{ say: `${name} merged into ${into}` },
		);
	const commit = async (words: string) => {
		const doing = async (...[edit, ctx]: Parameters<Parameters<typeof run>[0]>) => {
			await edit.commitSector({ id, message: words }, ctx);
			await acts.look();
		};
		await run(doing, { stay: true, say: "Committed" });
	};
	if (!(isThere || pending)) {
		return <Over name="merge" onClose={onClose} title={`Merge ${name}`} words={`${name} was closed meanwhile.`} />;
	}
	return (
		<Frame name="merge" onClose={onClose} title={`Merge ${name}`}>
			<div className={styles.form}>
				<p>
					Merges the branch <code>{branch}</code>, this sector's worktree, into <code>{into}</code> on this
					machine. Nothing is pushed.
				</p>
				<p className={shared.muted}>{isFresh ? factsOf(state, into).join(" · ") : "Looking…"}</p>
				{/* What changes by itself comes first: what one presses, below it, stays where it is. */}
				{close ? <Closing sector={id} /> : <Staying sector={id} />}
				<RunEnds also={also} ids={ids} lost={close ? "without that folder" : ""} onAlso={setWanted} />
				<ProjectChanges />
				{state === undefined ? null : <Conflicts paths={state.conflicts} into={into} />}
				{state === undefined ? null : (
					<Uncommitted
						isFresh={isFresh}
						onCommit={(words) => void commit(words)}
						pending={pending}
						proposed={plainWords(sector.report?.text ?? "") || name}
						state={state}
					/>
				)}
				<Field.Root>
					<Field.Label>Message</Field.Label>
					<Input onValueChange={setMessage} placeholder={`Merge ${name}`} value={written} />
				</Field.Root>
				<Toggle checked={squash} label="As a single commit" onChange={setSquash} />
				<Toggle checked={close} label="Close the sector after" name="close" onChange={setClose} />
				<p className={shared.muted}>There is no undo here: git can take a merge back.</p>
				<Actions error={error} holds={true} onClose={onClose}>
					<Submit
						icon={<Does.Merge />}
						disabled={!(isFresh && isReady(state))}
						onClick={() => void merge()}
						pending={pending}
					>
						Merge into {into}
						{close ? " and close" : ""}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}

/** What goes with the sector, once its work is in the project's branch. */
function Closing({ sector }: { readonly sector: string }) {
	const { data } = useKurowire();
	const agents = data.agents.filter((agent) => agent.sector === sector);
	return (
		<ul className={styles.list}>
			<li>Its folder and its branch are deleted. The work is in the project's branch by then.</li>
			<LeaveEnds agents={agents} archive={true} />
			{agents.length === 0 ? null : (
				<li>
					{namesOf(agents)}: {wordsFor(agents).archived}
				</li>
			)}
			<NotesEnd sector={sector} />
		</ul>
	);
}

/** That the sector is kept, and who still works in it. */
function Staying({ sector }: { readonly sector: string }) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const busy = data.agents.filter((agent) => agent.sector === sector && statuses.of(agent.id).activity === "working");
	return (
		<>
			<p className={shared.muted}>The sector stays as it is.</p>
			{busy.length === 0 ? null : (
				<p className={styles.warning}>
					{namesOf(busy)} {busy.length === 1 ? "is" : "are"} still working on it.
				</p>
			)}
		</>
	);
}

/** What isn't committed yet, and the way to commit it. */
function Uncommitted({
	state: { dirty, files },
	isFresh,
	proposed,
	pending,
	onCommit,
}: {
	readonly state: GitState;
	readonly isFresh: boolean;
	/** What the commit may be called. */
	readonly proposed: string;
	readonly pending: boolean;
	readonly onCommit: (message: string) => void;
}) {
	const [message, setMessage] = useState(proposed);
	if (dirty === 0) {
		return null;
	}
	return (
		<section className={styles.block}>
			<b>{counted(dirty, "file")} not committed yet</b>
			<ul className={styles.files}>
				{files.slice(0, LISTED).map(({ path, status }) => (
					<li key={path}>
						<code>{status}</code> {path}
					</li>
				))}
				{files.length > LISTED ? <li>and {dirty - LISTED} more</li> : null}
			</ul>
			<Input aria-label="Commit message" onValueChange={setMessage} placeholder="What changed" value={message} />
			<Button
				data-kurowire-commit=""
				disabled={!isFresh || message.trim() === ""}
				hierarchy="secondary"
				onClick={() => onCommit(message.trim())}
				pending={pending}
			>
				Commit them
			</Button>
		</section>
	);
}

function Conflicts({ paths, into }: { readonly paths: readonly string[]; readonly into: string }) {
	return paths.length === 0 ? null : (
		<section className={styles.block}>
			<b>It would conflict with {into}</b>
			<ul className={styles.files}>
				{paths.slice(0, LISTED).map((path) => (
					<li key={path}>{path}</li>
				))}
			</ul>
			<p className={shared.muted}>
				Ask an agent in this sector to merge <code>{into}</code> into it and resolve them, then merge.
			</p>
		</section>
	);
}

/** That the project itself has changes of its own, which may be in the way. */
function ProjectChanges() {
	const { git } = useKurowire();
	const dirty = git.get(CORE)?.dirty ?? 0;
	return dirty === 0 ? null : (
		<p className={shared.muted}>
			The project itself has {counted(dirty, "uncommitted file")}. Merging is refused if they are changes to files
			git knows.
		</p>
	);
}
