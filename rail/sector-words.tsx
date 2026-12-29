// What the list says of a sector: its icon with one mark for how it does, what goes on there, and how its branch stands.

import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon, CheckIcon, HomeIcon } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type CSSProperties, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Since } from "../clock.tsx";
import glances from "../glance/glance.module.css";
import shared from "../kurowire.module.css";
import { doing, taskOf, useKurowire } from "../kurowire.ts";
import { StatusDot } from "../parts/status-dot.tsx";
import { isRunning, nameIn, sectorOfRun } from "../runs/book.ts";
import { RunSign } from "../runs/line.tsx";
import type { GitState, Sector } from "../shapes.ts";
import { listenTo } from "../stores/signal.ts";
import { counted } from "../words.ts";
import styles from "./rail.module.css";
import { type Doer, type Line, line, type Mark, type Steps, type Story, storyOf } from "./story.ts";

/** What the list says of one sector. */
export interface Told extends Story {
	readonly doers: readonly Doer[];
	readonly git: GitState | undefined;
}

/** What goes on in `sector`: rendered again only when that changes. */
function useStory({ id: sector, report, count }: Sector): {
	readonly doers: readonly Doer[];
	readonly known: boolean;
	readonly story: Story;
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
			return JSON.stringify({ doers, known, story: storyOf({ report, count }, doers, data.tasks, runs) });
		}, [data, statuses, book, sector, report, count]),
	);
	return useMemo(() => JSON.parse(said) as ReturnType<typeof useStory>, [said]);
}

/** How long what went on stands after its end: a run that follows on the next begins within that. */
const LINGERS = 1500;
const asksPerson = ({ mark }: Story) => mark === "needs" || mark === "failed";

/**
 * `story`, but for a moment longer what it was while somebody worked: so the list doesn't flicker between two runs. Not
 * once one of `who` is there came or left: what went on may be that one's.
 */
function useLingering(story: Story, who: string): Story {
	const [{ shown, by }, setShown] = useState({ shown: story, by: who });
	const ends = shown.mark === "working" && story.mark !== "working";
	useEffect(() => {
		const wait = setTimeout(() => setShown({ shown: story, by: who }), ends ? LINGERS : 0);
		return () => clearTimeout(wait);
	}, [story, ends, who]);
	return by === who && ends && !asksPerson(story) ? shown : story;
}

/** Whether nothing goes on there and nobody is asked for: then that its work is merged is all there is to say. */
const isOver = ({ mark, lines: [first] }: Story) => mark === "" || (mark === "answered" && first?.text !== "");

/** What there is to say of `sector`, however much of it is shown. */
export function useTold(sector: Sector): Told {
	const { git } = useKurowire();
	const { doers, known, story } = useStory(sector);
	const shown = useLingering(story, doers.map(({ id }) => id).join(" "));
	const state = git.get(sector.id);
	const told = { ...shown, doers, git: state };
	if (sector.state !== "ready") {
		const words = sector.state === "preparing" ? "Preparing its folder…" : "Closing…";
		return { ...told, mark: "", steps: null, lines: [line("rests", words)] };
	}
	if (!known) {
		// Until all their sessions said how they stand the page doesn't know what is true.
		return { ...told, mark: "", steps: null, lines: [line("rests", "")] };
	}
	if (state?.merged && isOver(shown)) {
		const { base, merged } = state;
		const title = `Everything committed here is in ${base}`;
		return {
			...told,
			mark: "merged",
			steps: null,
			lines: [line("rests", `Merged into ${base}`, { since: merged.at ?? 0, sign: "merged", title })],
		};
	}
	return told;
}

const Icon = ({ kind }: { readonly kind: Sector["kind"] }) => (kind === "core" ? <HomeIcon /> : <CallSplitIcon />);

/** In a folded list: a sector's icon, and at its corner how it does. */
export const SectorSign = ({ kind, mark }: { readonly kind: Sector["kind"]; readonly mark: Mark }) => (
	<span className={styles.sectorIcon} data-mark={mark === "" ? undefined : mark}>
		<Icon kind={kind} />
		{mark === "" ? null : (
			<span className={styles.mark}>
				{mark === "working" || mark === "running" || mark === "merged" ? (
					<Sign of={mark} />
				) : (
					<StatusDot tone={mark} />
				)}
			</span>
		)}
	</span>
);

/** Before what goes on: a ring that turns, a square for what runs without its agent, a tick. */
function Sign({ of }: { readonly of: Line["sign"] }) {
	switch (of) {
		case "working":
			return <span aria-hidden="true" className={`${glances.spinner} ${styles.ring}`} data-kurowire-ring="" />;
		case "running":
			return <RunSign state="running" />;
		case "merged":
			return <CheckIcon />;
		default:
			return null;
	}
}

/** `naming`: its name is being written, over the place where it stands. */
export function SectorWords({
	sector: { name, kind },
	told: { lines, doers, git, mark, steps },
	naming,
}: {
	readonly sector: Sector;
	readonly told: Told;
	readonly naming: boolean;
}) {
	return (
		<span className={styles.sectorWords}>
			<span className={styles.sectorName}>
				<span className={styles.sectorIcon}>
					<Icon kind={kind} />
				</span>
				{naming ? null : <span className={styles.goes}>{name}</span>}
			</span>
			<span className={styles.goings}>
				{lines.map((each) => (
					<LineView key={each.lead + each.text} line={each} />
				))}
			</span>
			{steps === null ? null : <StepsView steps={steps} />}
			{/* Merged, nobody there has anything to say: all are at rest. */}
			{mark === "merged" ? null : (
				<span className={styles.sectorFoot}>
					<Dots doers={doers} />
					<GitLine kind={kind} state={git} />
				</span>
			)}
		</span>
	);
}

const LineView = ({ line: { kind, sign, lead, text, since, title } }: { readonly line: Line }) => (
	<span className={styles.now} data-kind={kind} data-kurowire-now="" title={title}>
		<span className={styles.sign}>
			<Sign of={sign} />
		</span>
		<span className={lead !== "" && sign === "" ? styles.said : styles.goes}>
			{lead === "" ? null : <b>{lead}</b>} {text}
		</span>
		{sign === "merged" ? (
			since > 0 && <TimeAgo at={since as EpochMs} className={styles.since} />
		) : (
			<Since className={styles.since} since={since} />
		)}
	</span>
);

/** The most steps that are parts of their own: more of them would be too narrow to be told apart. */
const PARTS = 12;

/** How far it is, in as many parts as there are steps. */
function StepsView({ steps: { done, of, unit, title } }: { readonly steps: Steps }) {
	return (
		<span className={styles.steps} data-kurowire-steps={`${done}/${of}`} title={title}>
			<span aria-hidden="true" className={styles.bar}>
				{of > PARTS ? (
					<span className={styles.part} style={{ "--share": done / of } as CSSProperties} />
				) : (
					Array.from({ length: of }, (_, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place alone.
						<span className={styles.part} data-done={index < done ? "" : undefined} key={index} />
					))
				)}
			</span>
			{done} of {of}
			{unit}
		</span>
	);
}

/** The most agents that are shown as dots. */
const DOTS = 6;

const Dots = ({ doers }: { readonly doers: readonly Doer[] }) => (
	<span className={styles.dots}>
		{doers.slice(0, DOTS).map(({ id, name, tone, words }) => (
			<span className={shared.dot} data-tone={tone} key={id} title={`${name}: ${words}`} />
		))}
		{doers.length > DOTS ? <span>+{doers.length - DOTS}</span> : null}
	</span>
);

/** How many facts of a branch there is room for; all of them are in its tooltip. */
const FACTS = 2;

/** What there is to say of a branch, what matters most first. */
function factsOf({ ahead, base, behind, conflicts, dirty, merged }: GitState): readonly string[] {
	if (merged !== null) {
		return [`merged into ${base}`];
	}
	return [
		...(conflicts.length > 0 ? ["conflicts"] : []),
		...(ahead > 0 ? [`${ahead} to merge`] : []),
		...(dirty > 0 ? [`${dirty} uncommitted`] : []),
		...(ahead + dirty === 0 && base !== "" ? ["nothing to merge yet"] : []),
		...(ahead + dirty > 0 && behind > 0 ? [`${behind} behind`] : []),
	];
}

function GitLine({ state, kind }: { readonly state: GitState | undefined; readonly kind: Sector["kind"] }) {
	if (state === undefined || !state.repo) {
		return null;
	}
	const { ahead, base, behind, branch, conflicts, dirty } = state;
	const facts = factsOf(state);
	const title = [
		`On the branch ${branch}`,
		...(ahead > 0 ? [`${counted(ahead, "commit")} to merge into ${base}`] : []),
		...(dirty > 0 ? [`${counted(dirty, "changed file")} not committed yet`] : []),
		...(behind > 0 ? [`${counted(behind, "commit")} of ${base} not in it`] : []),
		...(conflicts.length > 0 ? [`It would conflict with ${base} in ${conflicts.join(", ")}`] : []),
	].join("\n");
	return (
		<span className={styles.gitLine} data-conflict={conflicts.length > 0 ? "" : undefined} title={title}>
			{(facts.length === 0 && kind === "core" ? [branch] : facts.slice(0, FACTS)).map((fact) => (
				<span key={fact}>{fact}</span>
			))}
		</span>
	);
}
