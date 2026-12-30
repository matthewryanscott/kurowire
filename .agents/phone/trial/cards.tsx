// What stands on the map: from afar who it is and how it does, in letters that keep their size; from near the end of its
// conversation, as still text.

import { type CSSProperties, memo } from "react";
import { CellIcon, ClockIcon, NotesIcon, QuestionIcon } from "../../../icons.tsx";
import type { Mood } from "../../../kuro.ts";
import { Kuro } from "../../../kuro.tsx";
import { StepsBar } from "../../../parts/steps-bar.tsx";
import styles from "./phone.module.css";
import { CheckIcon, DescriptionIcon, MoreHorizIcon, WarningIcon } from "./pi.ts";
import { FAR } from "./stage.ts";
import { Said, Words } from "./talk.tsx";
import type { Agent, Box, Cell, Group, Item, Note, Tone } from "./world.ts";

const MOODS: Readonly<Record<Tone, Mood>> = {
	working: "works",
	waiting: "waits",
	needs: "calls",
	failed: "hurt",
	answered: "glad",
	idle: "asleep",
};
export const faceOf = (tone: Tone): Mood => MOODS[tone];
export const WORD: Readonly<Record<Tone, string>> = {
	working: "Running",
	waiting: "Waiting",
	needs: "Needs you",
	failed: "Failed",
	answered: "Done",
	idle: "Ready",
};

/** How it does, as a sign: a ring that turns, dots, a clock, a mark. */
export const Sign = ({ tone }: { readonly tone: Tone }) => (
	<span className={styles.sign} data-tone={tone}>
		{tone === "working" ? <i /> : null}
		{tone === "waiting" ? <MoreHorizIcon /> : null}
		{tone === "needs" ? <ClockIcon /> : null}
		{tone === "failed" ? <WarningIcon /> : null}
		{tone === "answered" ? <CheckIcon /> : null}
		{tone === "idle" ? <b /> : null}
	</span>
);

/** What an agent does, in one line: its step, else what it does now. */
export const lineOf = ({ tone, now, job }: Agent) => (tone === "idle" ? job : now);

const FarAgent = ({ agent }: { readonly agent: Agent }) => {
	const { name, role, operator, tone, plan } = agent;
	return (
		<div className={styles.far}>
			<span className={styles.farTop}>
				<Kuro mood={faceOf(tone)} />
				<Sign tone={tone} />
			</span>
			<strong className={styles.farName}>{name}</strong>
			<span className={styles.farRole} data-operator={operator ? "" : undefined}>
				{role}
			</span>
			<span className={styles.farNow} data-tone={tone}>
				{tone === "idle" ? "Ready" : lineOf(agent)}
			</span>
			{plan === undefined ? null : (
				<span className={styles.farPlan}>
					<StepsBar done={plan.done} of={plan.steps.length} />
				</span>
			)}
		</div>
	);
};

/** How many of the last things said there is room for on a card. */
const LAST = 5;
const NearAgent = ({ agent }: { readonly agent: Agent }) => {
	const { name, role, operator, tone, plan, talk, asks } = agent;
	return (
		<div className={styles.near}>
			<header className={styles.nearHead}>
				<Kuro mood={faceOf(tone)} />
				<span className={styles.nearWho}>
					<strong>{name}</strong>
					<span className={styles.role} data-operator={operator ? "" : undefined}>
						{role}
					</span>
				</span>
				<span className={styles.pill} data-tone={tone}>
					<Sign tone={tone} />
					{WORD[tone]}
				</span>
			</header>
			{plan === undefined ? null : (
				<div className={styles.planLine}>
					<span>{plan.steps[plan.done] ?? "All done"}</span>
					<StepsBar done={plan.done} of={plan.steps.length} />
					<small>
						{plan.done} of {plan.steps.length}
					</small>
				</div>
			)}
			<div className={styles.nearTalk}>
				<div>
					{talk.slice(-LAST).map((row, at) => (
						<Said key={`${row.at}${at}`} row={row} />
					))}
					{asks === undefined ? null : (
						<p className={styles.nearAsks}>
							<QuestionIcon />
							<span>
								Asks you {asks.questions.length === 1 ? "one thing" : `${asks.questions.length} things`}:{" "}
								{asks.about}
							</span>
						</p>
					)}
				</div>
			</div>
		</div>
	);
};

const NoteCard = ({ note, far }: { readonly note: Note; readonly far: boolean }) => (
	<div className={styles.note}>
		<header>
			<DescriptionIcon />
			<strong>{note.name}</strong>
		</header>
		{far ? null : (
			<div className={styles.noteText}>
				<Words text={note.text} />
			</div>
		)}
	</div>
);

const Many = ({ item, members }: { readonly item: Cell | Group; readonly members: readonly Item[] }) => (
	<div className={styles.many}>
		<header>
			{item.kind === "cell" ? <CellIcon /> : <NotesIcon />}
			<strong>{item.name}</strong>
			<small>{members.length}</small>
		</header>
		<ul>
			{members.map((member) => (
				<li key={member.id}>
					{member.kind === "agent" ? <Kuro mood={faceOf(member.tone)} /> : <DescriptionIcon />}
					<span>{member.name}</span>
					{member.kind === "agent" ? <Sign tone={member.tone} /> : null}
				</li>
			))}
		</ul>
	</div>
);

/**
 * What there is room for on a card of that size, in words the stylesheet has: `near` a conversation; from afar `wide`, `slim`
 * or `tiny`, and `low` where two lines don't fit under the name. Worked out here, as the map knows each card's size: asked of
 * each card by the browser (`@container`) it would cost more than all the rest of a card. `letters`: how much larger than
 * usual they are.
 */
export function sizeOf({ w, h }: Box, z: number, letters: number): string {
	if (z >= FAR) {
		return "near";
	}
	// Larger letters need more room: as if the card were that much smaller.
	const [wide, high] = [(w * z) / letters, (h * z) / letters];
	const across = (wide < 46 && "tiny") || (wide < 74 && "slim") || "wide";
	const down = (high < 68 && " flat") || (high < 100 && " low") || "";
	return `${across}${down}`;
}

/** What a screen reader says of it. */
export function said(item: Item, members: readonly Item[] = []): string {
	switch (item.kind) {
		case "agent": {
			const plan =
				item.plan === undefined
					? ""
					: `, step ${Math.min(item.plan.done + 1, item.plan.steps.length)} of ${item.plan.steps.length}`;
			return `${item.name}, ${item.role}, ${WORD[item.tone]}: ${lineOf(item)}${plan}`;
		}
		case "cell":
			return `${item.name}, a cell of ${members.length} agents`;
		case "group":
			return `${item.name}, a group of ${members.length} notes`;
		default:
			return `${item.name}, a note`;
	}
}

export const Card = memo(function CardView({
	item,
	members,
	size,
	isPicked,
	onOpen,
}: {
	readonly item: Item;
	readonly isPicked: boolean;
	/** Who is in it, for a cell or a group. */
	readonly members: readonly Item[];
	/** What there is room for (`sizeOf`). */
	readonly size: string;
	readonly onOpen: (id: string) => void;
}) {
	const { id, kind, box } = item;
	const far = size !== "near";
	return (
		<div
			aria-label={said(item, members)}
			className={styles.card}
			data-card={id}
			data-far={far ? size : undefined}
			data-hue={item.kind === "cell" ? item.hue : undefined}
			data-kind={kind}
			data-operator={item.kind === "agent" && item.operator ? "" : undefined}
			data-picked={isPicked ? "" : undefined}
			data-tint={"tint" in item ? item.tint : undefined}
			data-tone={item.kind === "agent" ? item.tone : undefined}
			// The keys and a screen reader; a finger is the map's.
			onKeyDown={(event) => {
				if (event.key === "Enter" || event.key === " ") {
					event.preventDefault();
					onOpen(id);
				}
			}}
			onClick={(event) => {
				// A screen reader's press comes as a click alone.
				if (event.detail === 0) {
					onOpen(id);
				}
			}}
			role="button"
			style={{ "--x": box.x, "--y": box.y, "--w": box.w, "--h": box.h } as CSSProperties}
			tabIndex={0}
		>
			{item.kind === "agent" ? far ? <FarAgent agent={item} /> : <NearAgent agent={item} /> : null}
			{item.kind === "note" ? <NoteCard far={far} note={item} /> : null}
			{item.kind === "cell" || item.kind === "group" ? <Many item={item} members={members} /> : null}
		</div>
	);
});
