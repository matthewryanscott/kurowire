// What the list says of a sector: who in it asks for a look, what goes on there, who is on it and how its branch does.

import { CheckIcon } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Since } from "../clock.tsx";
import glances from "../glance/glance.module.css";
import shared from "../kurowire.module.css";
import { doing, taskOf, useKurowire } from "../kurowire.ts";
import { StatusDot } from "../parts/status-dot.tsx";
import { isRunning, nameIn, sectorOfRun } from "../runs/book.ts";
import { RunSign } from "../runs/line.tsx";
import type { GitState, Report, Sector } from "../shapes.ts";
import { listenTo } from "../stores/signal.ts";
import { counted, percent } from "../words.ts";
import styles from "./rail.module.css";
import { type Doer, type Story, storyOf } from "./story.ts";

/** Who is in `sector`, and what goes on there: rendered again only when that changes. */
function useStory({ id: sector, report }: Sector): {
	readonly doers: readonly Doer[];
	readonly story: Story;
	readonly known: boolean;
} {
	const { data, statuses, book } = useKurowire();
	const subscribe = useMemo(() => listenTo([statuses, book]), [statuses, book]);
	// As one text, which is the same while nothing of it changed.
	const said = useSyncExternalStore(
		subscribe,
		useCallback(() => {
			const doers = data.agents
				.filter((agent) => agent.sector === sector)
				.map(({ id, name }): Doer => {
					const { answeredAt, touchedAt } = statuses.of(id);
					const task = taskOf({ data, statuses }, id)?.title ?? "";
					return { id, name, task, askedAt: touchedAt, answeredAt, ...doing({ data, statuses }, id) };
				});
			const known = doers.every(({ id }) => statuses.knows(id));
			const runs = data.runs
				.filter((run) => isRunning(run) && sectorOfRun(data, run) === sector)
				.map(({ id, at }) => ({ name: nameIn(book, id), at }));
			return JSON.stringify({ doers, known, story: storyOf(report, doers, data.tasks, runs) });
		}, [data, statuses, book, sector, report]),
	);
	return useMemo(() => JSON.parse(said) as ReturnType<typeof useStory>, [said]);
}

/** How long what went on stands after its end: a run that follows on the next begins within that. */
const LINGERS = 1500;

/**
 * `story`, but for a moment longer what it was while somebody worked: so the list doesn't flicker between two runs. Not
 * once one of `doers` came or left: what went on may be that one's.
 */
function useLingering(story: Story, doers: readonly Doer[]): Story {
	const who = doers.map(({ id }) => id).join(" ");
	const [{ shown, by }, setShown] = useState({ shown: story, by: who });
	useEffect(() => {
		const wait = setTimeout(() => setShown({ shown: story, by: who }), shown.working && !story.working ? LINGERS : 0);
		return () => clearTimeout(wait);
	}, [story, shown, who]);
	return by === who && shown.working && !story.working && story.needs === 0 ? shown : story;
}

const Ring = () => <span aria-hidden="true" className={`${glances.spinner} ${styles.ring}`} data-kurowire-ring="" />;

/** How the branch of `sector` stands, once its work is merged and nothing there needs anybody or goes on any more. */
function useMerged({ id, state, report }: Sector, story: Story): GitState | undefined {
	const { git } = useKurowire();
	const { needs, fresh, stands, working, waiting, behind } = story;
	const rests = !(working || waiting || (stands && report?.state === "blocked")) && needs + fresh + behind === 0;
	const now = git.get(id);
	return rests && state === "ready" && now?.merged ? now : undefined;
}

/** All there is to say of a sector whose work is in the project's branch. */
const MergedLine = ({ state: { base, merged } }: { readonly state: GitState }) => (
	<span className={styles.merged} data-kurowire-merged="" title={`Everything committed here is in ${base}`}>
		<CheckIcon />
		<span className={styles.goes}>Merged into {base}</span>
		{merged?.at ? <TimeAgo at={merged.at} className={styles.since} /> : null}
	</span>
);

/** In a folded list: whether anybody there works, and whether something asks for a look. */
export function SectorMarks({ sector }: { readonly sector: Sector }) {
	const { doers, known, story } = useStory(sector);
	const shown = useLingering(story, doers);
	const { needs, fresh, stands, now, runs, working, waiting, behind } = shown;
	const merged = useMerged(sector, shown);
	const state = stands && known ? sector.report?.state : undefined;
	const blocked = state === "blocked" ? `Blocked: ${sector.report?.text}` : "";
	if (merged !== undefined) {
		return (
			<span className={`${styles.marks} ${styles.merged}`} title={`Merged into ${merged.base}`}>
				<CheckIcon />
			</span>
		);
	}
	const [tone] = [
		...(needs > 0 || state === "blocked" ? ["needs"] : []),
		...(fresh > 0 || state === "review" || state === "done" ? ["answered"] : []),
		...(waiting && !working ? ["waiting"] : []),
	];
	return (
		<span className={styles.marks} title={[blocked, now, runs].filter((words) => words !== "").join(" · ")}>
			{tone === undefined ? null : <StatusDot tone={tone} />}
			{working ? <Ring /> : null}
			{!working && behind > 0 ? <RunSign state="running" /> : null}
		</span>
	);
}

/** The most agents that are shown as dots. */
const DOTS = 12;

/** `naming`: its name is being written, over the place where it stands. */
export function SectorWords({ sector, naming }: { readonly sector: Sector; readonly naming: boolean }) {
	const { git } = useKurowire();
	const { id, kind } = sector;
	const { doers, known, story } = useStory(sector);
	const { needs, fresh } = story;
	const shown = useLingering(story, doers);
	const merged = useMerged(sector, shown);
	return (
		<span className={styles.sectorWords}>
			<span className={styles.sectorName}>
				{naming ? null : <span className={styles.goes}>{sector.name}</span>}
				{needs > 0 ? <b data-tone="needs">{needs}</b> : null}
				{needs === 0 && fresh > 0 ? <b data-tone="answered">{fresh}</b> : null}
			</span>
			{merged === undefined ? (
				<>
					<Goings doers={doers} known={known} sector={sector} story={shown} />
					<span className={styles.sectorFoot}>
						<Dots doers={doers} />
						<GitLine kind={kind} state={git.get(id)} />
					</span>
				</>
			) : (
				<MergedLine state={merged} />
			)}
		</span>
	);
}

const Dots = ({ doers }: { readonly doers: readonly Doer[] }) => (
	<span className={styles.dots}>
		{doers.slice(0, DOTS).map((agent) => (
			<span className={shared.dot} data-tone={agent.tone} key={agent.id} title={`${agent.name}: ${agent.words}`} />
		))}
		{doers.length === 0 ? <span className={shared.muted}>No agents</span> : null}
	</span>
);

/**
 * What goes on in a sector, and what was reported there. It has as many lines while somebody works as while nobody does, so
 * the sectors below stay where they are.
 */
function Goings({
	sector: { state, report },
	story,
	doers,
	known,
}: {
	readonly sector: Sector;
	readonly story: Story;
	readonly doers: readonly Doer[];
	/** Whether all their sessions said how they stand: until then the page doesn't know what is true. */
	readonly known: boolean;
}) {
	if (state !== "ready") {
		return <span className={styles.report}>{state === "preparing" ? "Preparing its folder…" : "Closing…"}</span>;
	}
	if (report === null) {
		return doers.length === 0 && story.behind === 0 ? null : <Now story={story} />;
	}
	if (!known) {
		return <span className={styles.goings} />;
	}
	const { now, working, needs, stands, behind } = story;
	const alone = stands && report.state !== "working" && !working && needs === 0 && behind === 0;
	if (alone) {
		return (
			<span className={styles.goings}>
				<Said alone={true} report={report} stands={true} />
			</span>
		);
	}
	// It waits for the person: that comes before who works.
	const isFirst = stands && report.state === "blocked";
	return (
		<span className={styles.goings}>
			{isFirst ? <Said report={report} stands={true} /> : null}
			<Now story={story} />
			{/* What was said last makes room where somebody waits or works and something runs. */}
			{isFirst || (!stands && now !== "" && behind > 0) ? null : <Said report={report} stands={stands} />}
		</span>
	);
}

/** What goes on there now: what its agents do, and what runs without them in a line of its own. */
const Now = ({ story: { now, runs, working, needs, behind } }: { readonly story: Story }) => (
	<>
		{now === "" ? null : (
			<span className={styles.now} data-kurowire-now="" data-needs={needs > 0 ? "" : undefined} title={now}>
				{working ? <Ring /> : null}
				<span className={styles.goes}>{now}</span>
			</span>
		)}
		{behind === 0 ? null : (
			<span className={styles.now} data-kurowire-now-runs="" title={`${runs} in the background`}>
				<RunSign state="running" />
				<span className={styles.goes}>{runs}</span>
				<Since className={styles.since} since={behind} />
			</span>
		)}
	</>
);

const STATE_WORDS = { working: "Working", blocked: "Blocked", review: "Ready to review", done: "Done" } as const;

/** Where the work stands, as somebody last said it; `stands`: it is true still. `alone`: there is room for more of it. */
function Said({
	report: { by, text, state, progress },
	stands,
	alone = false,
}: {
	readonly report: Report;
	readonly stands: boolean;
	readonly alone?: boolean;
}) {
	// Done, a full line would say nothing the words don't.
	const share = stands && state === "working" && progress !== null && progress < 1 ? progress : undefined;
	return (
		<span
			className={styles.report}
			data-alone={alone ? "" : undefined}
			data-old={stands ? undefined : ""}
			data-report={state}
			title={`${by}: ${text}`}
		>
			<span className={styles.said}>
				<i>{stands ? STATE_WORDS[state] : "Last:"}</i> {text}
			</span>
			{share === undefined ? null : (
				<span className={styles.progress} data-kurowire-progress="">
					{percent(share)}%
					<span className={styles.bar}>
						<span className={styles.share} style={{ inlineSize: `${percent(share)}%` }} />
					</span>
				</span>
			)}
		</span>
	);
}

function GitLine({ state, kind }: { readonly state: GitState | undefined; readonly kind: Sector["kind"] }) {
	if (state === undefined || !state.repo) {
		return null;
	}
	const { ahead, base, behind, branch, conflicts, dirty, merged } = state;
	if (merged !== null) {
		return <span className={styles.gitLine}>merged into {base}</span>;
	}
	const late = `${counted(behind, "commit")} behind ${base}`;
	if (kind === "worktree" && ahead + dirty === 0) {
		return (
			<span className={styles.gitLine} title={behind === 0 ? undefined : late}>
				nothing to merge yet
			</span>
		);
	}
	const parts = [
		...(ahead > 0 ? [{ text: `↑${ahead}`, title: `${counted(ahead, "commit")} to merge` }] : []),
		...(behind > 0 ? [{ text: `↓${behind}`, title: late }] : []),
		...(dirty > 0 ? [{ text: `●${dirty}`, title: `${counted(dirty, "file")} not committed` }] : []),
	];
	return (
		<span className={styles.gitLine} data-conflict={conflicts.length > 0 ? "" : undefined}>
			{parts.length === 0
				? branch
				: parts.map(({ text, title }) => (
						<span key={text} title={title}>
							{text}
						</span>
					))}
		</span>
	);
}
