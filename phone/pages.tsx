// What one sees inside of a card on a phone, as wide as that: a conversation with its box, who is in a cell, a note, the notes
// of a group.

import { AddIcon, CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { Composer, type ComposerProps, TranscriptDock } from "@earendil-works/pi-roam/v1/web/transcript";
import { type CSSProperties, memo, useEffect, useMemo, useState } from "react";
import { AboveBoxOnly } from "../cards/above-box.tsx";
import cards from "../cards/cards.module.css";
import { Either } from "../cards/either.tsx";
import { FillsContext } from "../cards/still.tsx";
import type { CellView } from "../cells/cell-card.tsx";
import { giveAsOne } from "../cells/give.ts";
import { GlanceFeed } from "../glance/feed.tsx";
import glances from "../glance/glance.module.css";
import { useBeginning } from "../glance/held.tsx";
import { Job } from "../glance/job.tsx";
import { stepOf, usePlan } from "../glance/plan.tsx";
import type { GroupView } from "../groups/group-card.tsx";
import { useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NotePlace } from "../parts/note-place.tsx";
import { PinIcon } from "../parts/pin-icon.tsx";
import { StepsBar } from "../parts/steps-bar.tsx";
import { AnswerFoot } from "../questions/dock.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { OneAgent } from "../sheets/agent-row.tsx";
import { LongList } from "../sheets/long.tsx";
import { Row, Rows } from "../sheets/row.tsx";
import { useStatus } from "../stores/statuses.ts";
import { counted, plainWords } from "../words.ts";
import { useWriting, writesInBox } from "../writing.ts";
import styles from "./inside.module.css";
import type { Page } from "./order.ts";
import type { Standing } from "./pager.tsx";
import { isTold } from "./riding.ts";

/** Its plan, in a line that opens all of it. While one writes it gives its room up. */
const PlanStrip = memo(function PlanStripView({ agent }: { readonly agent: Agent }) {
	const { acts } = useStill();
	const plan = usePlan(agent);
	if (plan === undefined) {
		return null;
	}
	return (
		<button
			className={styles.plan}
			data-kurowire-plan={plan.look}
			onClick={() => acts.open({ kind: "plan", id: agent.id })}
			type="button"
		>
			<span>{stepOf(plan)}</span>
			<small>
				{plan.done} of {plan.steps.length}
			</small>
			<StepsBar done={plan.done} of={plan.steps.length} />
		</button>
	);
});

/** So many letters of what it said last fill the screen: it is there at once then, and all of it as one has come to rest. */
const SCREEN = 1600;
/** So long one reads what an agent at work does until its own conversation comes, with each word as that is written. */
const READS_ALONG = 1000;

const AgentPage = memo(function AgentPageView({ agent, stands }: { readonly agent: Agent; readonly stands: Standing }) {
	const { id } = agent;
	const { awake, statuses } = useStill();
	const { tone } = useDoing(id);
	// One that works runs anyway. Who rests is woken by whoever goes to its field, not by being passed.
	const isReadAlong = useStatus(statuses, id).runs && stands === "rested";
	useEffect(() => {
		if (!isReadAlong) {
			return;
		}
		const wait = setTimeout(() => void awake.ask(id), READS_ALONG);
		return () => clearTimeout(wait);
	}, [awake, id, isReadAlong]);
	/** Where the buttons of what it asks stand: in the place of the box, for as long as that is in sight. */
	const [foot, setFoot] = useState<HTMLElement | null>(null);
	const [asking, setAsking] = useState(0);
	// Nobody has the box taken from under the caret.
	const isInBox = useWriting(writesInBox);
	const isAsking = asking > 0 && !isInBox;
	const place = useMemo(() => {
		const onSeen = () => {
			setAsking((now) => now + 1);
			return () => setAsking((now) => now - 1);
		};
		return { element: foot, onSeen };
	}, [foot]);
	return (
		<>
			<GlanceFeed id={id} />
			<PlanStrip agent={agent} />
			<div
				className={`${cards.body} ${styles.rides}`}
				data-asking={flag(isAsking)}
				data-kurowire-rides=""
				data-kurowire-scrolls=""
				data-shows="shown"
			>
				<AnswerFoot.Provider value={place}>
					<AboveBoxOnly isThere={stands !== "beside"}>
						<FillsContext.Provider value={stands === "rested" ? Number.POSITIVE_INFINITY : SCREEN}>
							<Either id={id} isSeen={stands !== "beside"}>
								<div className={glances.small}>
									<Job agent={agent} working={tone === "working"} />
								</div>
							</Either>
						</FillsContext.Provider>
					</AboveBoxOnly>
				</AnswerFoot.Provider>
				<div className={styles.answers} data-kurowire-foot="" hidden={!isAsking} ref={setFoot} />
			</div>
		</>
	);
});

/** What it is for, who is in it, and a box to give all of them something to do. */
function CellPage({ view: { cell, members } }: { readonly view: CellView }) {
	const { acts, mayEdit, statuses, workspace } = useStill();
	const where = useMemo(() => ({ workspace }), [workspace]);
	const send: ComposerProps["send"] = async (parts) => {
		const text = parts.map((part) => (typeof part === "string" ? part : part.label)).join("");
		await giveAsOne({ acts, statuses }, cell.name, members, text);
	};
	return (
		<div className={styles.rides} data-kurowire-rides="">
			<div className={styles.plain}>
				{cell.goal === "" ? null : <p className={styles.goal}>{plainWords(cell.goal)}</p>}
				<Rows>
					<LongList
						draw={(agent, told) => (
							<OneAgent agent={agent} facts={told?.(agent)} key={agent.id} onPick={({ id }) => acts.focus(id)} />
						)}
						rows={members}
					/>
					{mayEdit ? (
						<Row
							icon={<AddIcon />}
							name="Spawn one in it"
							onPress={() => acts.open({ kind: "agent", cell: cell.id })}
						/>
					) : null}
				</Rows>
			</div>
			{mayEdit && members.length > 0 ? (
				<TranscriptDock>
					<Composer
						draft={`cell/${cell.id}`}
						placeholder={`Something for ${counted(members.length, "agent")} to do`}
						send={send}
						slots={NO_SLOTS}
						where={where}
					/>
				</TranscriptDock>
			) : null}
		</div>
	);
}
/** Files and what else a session's own box takes have nowhere to go there. */
const NO_SLOTS: ComposerProps["slots"] = [];

function NotePage({ pin }: { readonly pin: Pin }) {
	/** Whether the browser says nothing of a keyboard: then Done would lie under it. It stays where it is while one writes. */
	const [isUntold] = useState(() => !isTold());
	return (
		<div
			className={`${cards.body} ${styles.note}`}
			data-kurowire-rides=""
			data-kurowire-scrolls=""
			data-shows="shown"
			data-tint={pin.tint}
			data-untold={flag(isUntold)}
		>
			<NotePlace pin={pin} />
		</div>
	);
}

/** All of a group's notes say so many lines together of what they begin with; one says two at least, and none more than eight. */
const LINES = { all: 24, least: 2, most: 8 };
const linesFor = (notes: number): number => Math.max(LINES.least, Math.min(LINES.most, Math.floor(LINES.all / notes)));

const NoteRow = ({ note }: { readonly note: Pin }) => {
	const { acts } = useStill();
	const { id, kind, name, tint } = note;
	return (
		<div className={styles.noteRow} data-tint={tint}>
			<Row
				icon={<PinIcon kind={kind} />}
				leads={true}
				line={useBeginning(note)}
				name={plainWords(name)}
				onPress={() => acts.focus(id)}
			/>
		</div>
	);
};

/** Its notes in a list, each with what it begins with, or the one of them that is open. */
const GroupPage = ({ view, open }: { readonly view: GroupView; readonly open: string | undefined }) => {
	const { group, notes } = view;
	const { acts } = useStill();
	const note = notes.find(({ id }) => id === open);
	return note === undefined ? (
		<div className={styles.plain}>
			<div style={{ "--lines": linesFor(notes.length) } as CSSProperties}>
				<Rows>
					{notes.map((each) => (
						<NoteRow key={each.id} note={each} />
					))}
				</Rows>
			</div>
		</div>
	) : (
		<>
			<button
				className={styles.trail}
				data-kurowire-trail=""
				data-tint={note.tint}
				onClick={() => acts.focus(group.id)}
				type="button"
			>
				<CloseIcon />
				{note.name}
			</button>
			<NotePage pin={note} />
		</>
	);
};

/** `open`: the card one is inside of, which may be a note of that group. */
export function PageOf({
	page,
	stands,
	open,
}: {
	readonly page: Page;
	readonly stands: Standing;
	readonly open: string | undefined;
}) {
	switch (page.kind) {
		case "agent":
			return <AgentPage agent={page.agent} stands={stands} />;
		case "cell":
			return <CellPage view={page.view} />;
		case "note":
			return <NotePage pin={page.pin} />;
		case "group":
			return <GroupPage open={open} view={page.view} />;
	}
}
