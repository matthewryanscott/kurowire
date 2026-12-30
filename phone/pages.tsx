// What one sees inside of a card on a phone, as wide as that: a conversation with its box, who is in a cell, a note, the notes
// of a group.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AddIcon, ChevronRightIcon, DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import { Composer, type ComposerProps, TranscriptDock } from "@earendil-works/pi-roam/v1/web/transcript";
import { memo, type ReactNode, useMemo, useState } from "react";
import { AboveBoxOnly } from "../cards/above-box.tsx";
import cards from "../cards/cards.module.css";
import { Either } from "../cards/either.tsx";
import type { CellView } from "../cells/cell-card.tsx";
import { giveAsOne } from "../cells/give.ts";
import { FaceOf } from "../glance/face.tsx";
import glances from "../glance/glance.module.css";
import { Job } from "../glance/job.tsx";
import { StatusPill } from "../glance/pill.tsx";
import { stepOf, usePlan } from "../glance/plan.tsx";
import type { GroupView } from "../groups/group-card.tsx";
import { useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NotePlace } from "../parts/note-place.tsx";
import { StepsBar } from "../parts/steps-bar.tsx";
import { AnswerFoot } from "../questions/dock.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { counted, plainWords } from "../words.ts";
import styles from "./inside.module.css";
import type { Page } from "./order.ts";
import type { Standing } from "./pager.tsx";
import { useSays } from "./says.ts";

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

const AgentPage = memo(function AgentPageView({ agent, stands }: { readonly agent: Agent; readonly stands: Standing }) {
	const { id } = agent;
	const { tone } = useDoing(id);
	/** Where the buttons of what it asks stand: in the place of the box, for as long as that is in sight. */
	const [foot, setFoot] = useState<HTMLElement | null>(null);
	const [isAsking, setAsking] = useState(false);
	const place = useMemo(() => ({ element: foot, onSeen: setAsking }), [foot]);
	return (
		<>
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
						<Either id={id} isSeen={stands !== "beside"} mayLive={stands === "alive"}>
							<div className={glances.small}>
								<Job agent={agent} working={tone === "working"} />
							</div>
						</Either>
					</AboveBoxOnly>
				</AnswerFoot.Provider>
				<div className={styles.answers} hidden={!isAsking} ref={setFoot} />
			</div>
		</>
	);
});

/** A row for what is in something: a press steps into it. */
const Row = ({
	icon,
	name,
	says,
	end,
	onOpen,
}: {
	readonly icon: ReactNode;
	readonly name: string;
	readonly says?: string;
	readonly end: ReactNode;
	readonly onOpen: () => void;
}) => (
	<li>
		<button className={styles.row} onClick={onOpen} type="button">
			{icon}
			<span className={styles.rowWords}>
				<strong>{name}</strong>
				{says === undefined ? null : <small>{says}</small>}
			</span>
			{end}
		</button>
	</li>
);

const Member = memo(function MemberView({ agent }: { readonly agent: Agent }) {
	const { acts } = useStill();
	const id: SessionId = agent.id;
	const does = useDoing(id);
	return (
		<Row
			end={<StatusPill brief={true} does={does} id={id} now="" />}
			icon={<FaceOf id={id} tone={does.tone} />}
			name={agent.name}
			onOpen={() => acts.focus(id)}
			says={useSays(agent, does)}
		/>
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
				<ul>
					{members.map((agent) => (
						<Member agent={agent} key={agent.id} />
					))}
				</ul>
				{mayEdit ? (
					<button
						className={styles.row}
						data-add=""
						onClick={() => acts.open({ kind: "agent", cell: cell.id })}
						type="button"
					>
						<AddIcon />
						<span className={styles.rowWords}>Spawn one in it</span>
					</button>
				) : null}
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

const NotePage = ({ pin }: { readonly pin: Pin }) => (
	<div className={`${cards.body} ${styles.note}`} data-kurowire-rides="" data-kurowire-scrolls="" data-shows="shown">
		<NotePlace pin={pin} />
	</div>
);

/** Its notes in a list, or the one of them that is open. */
const GroupPage = ({ view: { notes }, open }: { readonly view: GroupView; readonly open: string | undefined }) => {
	const { acts } = useStill();
	const note = notes.find(({ id }) => id === open);
	return note === undefined ? (
		<div className={styles.plain}>
			<ul>
				{notes.map(({ id, name }) => (
					<Row
						end={<ChevronRightIcon />}
						icon={<DescriptionIcon />}
						key={id}
						name={name}
						onOpen={() => acts.focus(id)}
					/>
				))}
			</ul>
		</div>
	) : (
		<NotePage pin={note} />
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
