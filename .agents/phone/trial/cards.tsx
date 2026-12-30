// What stands on the map: from afar who it is and how it does, in letters that keep their size; from near the end of its
// conversation, as still text.

import { type CSSProperties, memo } from "react";
import { CellIcon, ClockIcon, NotesIcon, QuestionIcon } from "../../../icons.tsx";
import type { Mood } from "../../../kuro.ts";
import { Kuro } from "../../../kuro.tsx";
import { StepsBar } from "../../../parts/steps-bar.tsx";
import styles from "./phone.module.css";
import { CheckIcon, DescriptionIcon, MoreHorizIcon, WarningIcon } from "./pi.ts";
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

/** All that turns does so on one beat: as if each had begun with the page. */
const onBeat = (ring: HTMLElement | null) => {
	for (const each of ring?.getAnimations() ?? []) {
		each.startTime = 0;
	}
};
/** How it does, as a sign: a ring that turns, dots, a clock, a mark. */
export const Sign = ({ tone }: { readonly tone: Tone }) => (
	<span className={styles.sign} data-tone={tone}>
		{tone === "working" ? <i ref={onBeat} /> : null}
		{tone === "waiting" ? <MoreHorizIcon /> : null}
		{tone === "needs" ? <ClockIcon /> : null}
		{tone === "failed" ? <WarningIcon /> : null}
		{tone === "answered" ? <CheckIcon /> : null}
		{tone === "idle" ? <b /> : null}
	</span>
);

/** What an agent does, in one line: its step, else what it does now. */
export const lineOf = ({ tone, now, job }: Agent) => (tone === "idle" ? job : now);

const FarAgent = ({ agent, size }: { readonly agent: Agent; readonly size: Size }) => {
	const { name, role, operator, tone, plan } = agent;
	const isName = size === "name";
	if (size === "name low") {
		return (
			<div className={styles.line}>
				<strong className={styles.farName}>{name}</strong>
				<Sign tone={tone} />
			</div>
		);
	}
	return (
		<div className={styles.far}>
			<span className={styles.farTop}>
				<Kuro mood={faceOf(tone)} />
				<Sign tone={tone} />
			</span>
			<strong className={styles.farName}>{name}</strong>
			{isName ? null : (
				<>
					<span className={styles.farRole} data-operator={operator ? "" : undefined}>
						{role}
					</span>
					<span className={styles.farNow} data-tone={tone}>
						{tone === "idle" ? "Ready" : lineOf(agent)}
					</span>
				</>
			)}
			{plan === undefined || isName ? null : (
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

/** How wide a card is on the screen, in pixels, from which on it shows more. */
const NAMED = 46;
const GLANCED = 90;
const READ = 260;
/** How high a card has to be for a face over its name. */
const FACED = 44;
/**
 * `name low`: no room for the face, only for the name with its sign beside it. `glance low`: none for a second line of what it
 * does; `glance flat`: for none of it.
 */
export type Size = "mark" | "name" | "name low" | "glance" | "glance low" | "glance flat" | "end";
/**
 * What there is room for on a card. It goes by how wide that is on the screen, not by the zoom, and by what a card may cost
 * there (Kei's measurements, `REPORT.md` of the sector "Fast with hundreds"): a `mark` is its colour alone, a `name` has its
 * face, a `glance` says what it does, an `end` has the last words of the conversation. Worked out here, as the map knows each
 * card's size: asked of each card by the browser (`@container`) it would cost more than all the rest of a card. `letters`: how
 * much larger than usual they are.
 */
export function sizeOf({ w, h }: Box, z: number, letters: number): Size {
	if (w * z >= READ) {
		return "end";
	}
	// Larger letters need more room: as if the card were that much smaller.
	const [wide, high] = [(w * z) / letters, (h * z) / letters];
	if (wide < NAMED) {
		return "mark";
	}
	if (wide < GLANCED) {
		return high < FACED ? "name low" : "name";
	}
	return (high < 68 && "glance flat") || (high < 100 && "glance low") || "glance";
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
	isFilled,
	isPicked,
	onOpen,
}: {
	readonly item: Item;
	readonly isPicked: boolean;
	/** Who is in it, for a cell or a group. */
	readonly members: readonly Item[];
	/** What there is room for (`sizeOf`). */
	readonly size: Size;
	/** Whether that is in it. A card that has only just come near is an empty box in its colours, until the map rests. */
	readonly isFilled: boolean;
	readonly onOpen: (id: string) => void;
}) {
	const { id, kind, box } = item;
	const far = size !== "end";
	const isShown = isFilled && size !== "mark";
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
			{isShown && item.kind === "agent" ? (
				far ? (
					<FarAgent agent={item} size={size} />
				) : (
					<NearAgent agent={item} />
				)
			) : null}
			{isShown && item.kind === "note" ? <NoteCard far={far} note={item} /> : null}
			{isShown && (item.kind === "cell" || item.kind === "group") ? <Many item={item} members={members} /> : null}
		</div>
	);
});
