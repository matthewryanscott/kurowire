// A sector whose work goes into the project's branch. On a phone it says the same in another order: what comes of it first.

import { Button, Field, Input } from "@earendil-works/elanor-react";
import { WarningIcon } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { usePhone } from "../phone/form.ts";
import { RunEnds, useEndRuns } from "../runs/ends.tsx";
import { type Agent, CORE, type GitState, type Sector } from "../shapes.ts";
import { useStatuses } from "../stores/statuses.ts";
import { capital, counted, plainWords } from "../words.ts";
import { Over } from "./ask.tsx";
import styles from "./dialogs.module.css";
import { LeaveEnds, NotesEnd, namesOf, wordsFor } from "./ends.tsx";
import { Actions, Frame, Submit, Toggle, useCalls } from "./frame.tsx";
import its from "./merge.module.css";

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

/** What is picked in it and what it does, in a window and in a sheet. */
function useMerging({ id, name }: Sector, onClose: () => void) {
	const { acts, data, git } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const state = git.get(id);
	const into = state?.base ?? "the project's branch";
	const [written, setMessage] = useState("");
	const [squash, setSquash] = useState(false);
	const [close, setClose] = useState(true);
	const message = written.trim();
	const agents = data.agents.filter((agent) => agent.sector === id);
	const ids = agents.map((agent) => agent.id);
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
	return {
		...{ state, into, agents, pending, error, merge, commit },
		...{ written, setMessage, squash, setSquash, close, setClose, also, setWanted },
	};
}
interface Merging extends ReturnType<typeof useMerging> {
	readonly sector: Sector;
	/** Whether git was read since this was asked. */
	readonly isFresh: boolean;
}

function Merge({
	sector,
	isThere,
	isFresh,
	onClose,
}: Pick<Merging, "sector" | "isFresh"> & {
	/** Whether it is open still. */
	readonly isThere: boolean;
	readonly onClose: () => void;
}) {
	const merging = { ...useMerging(sector, onClose), sector, isFresh };
	const { pending, error, merge, into, close, state } = merging;
	const isPhone = usePhone();
	const { name } = sector;
	if (!(isThere || pending)) {
		return <Over name="merge" onClose={onClose} title={`Merge ${name}`} words={`${name} was closed meanwhile.`} />;
	}
	const Parts = isPhone ? InSheet : InWindow;
	return (
		<Frame low={true} name="merge" onClose={onClose} title={`Merge ${name}`}>
			<div className={styles.form}>
				<Parts {...merging} />
				<p className={shared.muted}>There is no undo here: git can take a merge back.</p>
				<Actions error={error} holds={true} onClose={onClose}>
					<Submit
						icon={<Does.Merge />}
						disabled={!(isFresh && isReady(state))}
						onClick={() => void merge()}
						pending={pending}
					>
						Merge into {into}
						{close ? `${isPhone ? "," : ""} and close` : ""}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}

function InWindow(merging: Merging) {
	const { sector, isFresh, state, into, close, setClose } = merging;
	return (
		<>
			<p>
				Merges the branch <code>{sector.branch}</code>, this sector's worktree, into <code>{into}</code> on this
				machine. Nothing is pushed.
			</p>
			<p className={shared.muted}>{isFresh ? factsOf(state, into).join(" · ") : "Looking…"}</p>
			{/* What changes by itself comes first: what one presses, below it, stays where it is. */}
			{close ? <Closing sector={sector.id} /> : <Staying sector={sector.id} />}
			<Runs {...merging} />
			<InTheWay {...merging} />
			<Uncommitted {...merging} />
			<Message {...merging} />
			<AsOne {...merging} />
			<Toggle checked={close} label="Close the sector after" name="close" onChange={setClose} />
		</>
	);
}

/** On a phone what comes of it is first, and only what there is to say of it. */
function InSheet(merging: Merging) {
	const { sector, isFresh, state, into, close, setClose, squash, agents } = merging;
	return (
		<>
			<Uncommitted {...merging} />
			<p className={shared.muted}>
				<code>{sector.branch}</code> goes into <code>{into}</code> on this machine. Nothing is pushed.
			</p>
			{isFresh ? <Facts into={into} state={state} /> : <p className={shared.muted}>Looking…</p>}
			<InTheWay {...merging} />
			<Toggle
				checked={close}
				hint={close ? closesWith(agents) : "It stays as it is"}
				label="Close the sector after"
				name="close"
				onChange={setClose}
			/>
			{close ? <Ending agents={agents} sector={sector.id} /> : <Busy sector={sector.id} />}
			<Runs {...merging} />
			<AsOne {...merging} />
			{squash ? <Message {...merging} /> : null}
		</>
	);
}

const Runs = ({ agents, also, close, setWanted }: Merging) => (
	<RunEnds also={also} ids={agents.map(({ id }) => id)} lost={close ? "without that folder" : ""} onAlso={setWanted} />
);
const InTheWay = ({ state, into }: Merging) => (
	<>
		<ProjectChanges />
		{state === undefined ? null : <Conflicts into={into} paths={state.conflicts} />}
	</>
);
const Message = ({ written, setMessage, sector }: Merging) => (
	<Field.Root>
		<Field.Label>Message</Field.Label>
		<Input onValueChange={setMessage} placeholder={`Merge ${sector.name}`} value={written} />
	</Field.Root>
);
const AsOne = ({ squash, setSquash }: Merging) => (
	<Toggle checked={squash} label="As a single commit" name="squash" onChange={setSquash} />
);

/** What is in it, for the eye of somebody who walks. */
function Facts({ state, into }: { readonly state: GitState | undefined; readonly into: string }) {
	if (state === undefined || state.merged !== null || state.ahead === 0) {
		return <p className={shared.muted}>{capital(factsOf(state, into).join(" · "))}</p>;
	}
	const { ahead, added, removed, behind, conflicts } = state;
	return (
		<div className={its.facts}>
			<span>
				<b>{ahead}</b> {ahead === 1 ? "commit" : "commits"}
			</span>
			<span>
				<b data-more={flag(added > 0)}>+{added}</b> <b data-less={flag(removed > 0)}>−{removed}</b>
			</span>
			{conflicts.length === 0 ? <span>no conflicts</span> : null}
			{behind > 0 ? (
				<span>
					{behind} behind {into}
				</span>
			) : null}
		</div>
	);
}

/** What closing it does with `agents`, in a line. */
const closesWith = (agents: readonly Agent[]): string =>
	agents.length === 0
		? "Its folder and its branch go"
		: `${namesOf(agents)} ${agents.length === 1 ? "goes" : "go"} to Pi's Archive, and its folder goes`;

/** What else ends then, if anything does. */
const Ending = ({ agents, sector }: { readonly agents: readonly Agent[]; readonly sector: string }) => (
	<ul className={styles.list}>
		<LeaveEnds agents={agents} archive={true} />
		<NotesEnd sector={sector} />
	</ul>
);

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
const Staying = ({ sector }: { readonly sector: string }) => (
	<>
		<p className={shared.muted}>The sector stays as it is.</p>
		<Busy sector={sector} />
	</>
);
/** Who still works in `sector`. */
function Busy({ sector }: { readonly sector: string }) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const busy = data.agents.filter((agent) => agent.sector === sector && statuses.of(agent.id).activity === "working");
	return busy.length === 0 ? null : (
		<p className={styles.warning}>
			{namesOf(busy)} {busy.length === 1 ? "is" : "are"} still working on it.
		</p>
	);
}

/** What isn't committed yet, and the way to commit it. */
function Uncommitted({ state, isFresh, sector, pending, commit }: Merging) {
	const [message, setMessage] = useState(plainWords(sector.report?.text ?? "") || sector.name);
	const isPhone = usePhone();
	if (state === undefined || state.dirty === 0) {
		return null;
	}
	const { dirty, files } = state;
	return (
		<section className={`${styles.block} ${isPhone ? its.warns : ""}`}>
			<b>
				{isPhone ? <WarningIcon /> : null}
				{counted(dirty, "file")} not committed yet
			</b>
			{isPhone ? <p>Only what is committed can be merged.</p> : null}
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
				onClick={() => void commit(message.trim())}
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
