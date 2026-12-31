// A card that isn't an agent's, as one sees it from afar, on a desk and on a phone: its sign and its name, and of one that holds
// several who or what that is, in rows that fill it: a note with its beginning, an agent with what it does. What has no room for a
// row is counted.

import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { type CSSProperties, memo, type ReactNode, useMemo } from "react";
import { cellPill, useByUrgency, useCellDoing } from "../cells/cell-doing.ts";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { PinIcon } from "../parts/pin-icon.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { useStart } from "../starts/held.ts";
import { noteOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { counted, plainWords } from "../words.ts";
import { FaceOf } from "./face.tsx";
import { GlanceFeed } from "./feed.tsx";
import styles from "./held.module.css";
import { PillView, StatusPill } from "./pill.tsx";
import { useHigh, useRoom, useRows, useWide } from "./room.ts";
import { useSaysInRow } from "./says.ts";

/** Its sign and its name: beside each other where both have room, else one below the other. */
export function HeldHead({
	id,
	name,
	sign,
	isBrief,
	isAlone = false,
	named = 1,
	holds = false,
	children,
}: {
	readonly id: string;
	readonly name: string;
	readonly sign: ReactNode;
	/** Whether there is room for no more than its name. */
	readonly isBrief: boolean;
	/** Whether what it holds has no room below it. */
	readonly isAlone?: boolean;
	/** In how many lines its name stands beside its sign. */
	readonly named?: number;
	/** Whether it is over what the card holds: then it is larger than the names of that. */
	readonly holds?: boolean;
	/** What stands at its end. */
	readonly children?: ReactNode;
}) {
	const isWide = useWide(id);
	// As with large letters: too low for one below the other.
	const isFlat = useHigh(id) === "flat" && !isBrief;
	const end = isBrief || isFlat ? null : children;
	return (
		<header
			className={styles.head}
			data-below={flag((isAlone || !isWide) && !isFlat)}
			data-holds={flag(holds)}
			data-wraps={flag(named > 1 && isWide && !isFlat)}
			style={{ "--named": named } as CSSProperties}
		>
			{sign}
			<strong>{plainWords(name)}</strong>
			{end}
		</header>
	);
}

/** A note's name and what it begins with, as much as has room; a board and a widget have their name alone. `end`: beside the name. */
export function NoteHeld({
	pin,
	isBrief,
	corner = "card",
	end,
}: {
	readonly pin: Pin;
	/** Whether there is room for no more than its name. */
	readonly isBrief: boolean;
	readonly corner?: "card" | "cell";
	readonly end?: ReactNode;
}) {
	const { id, kind, name } = pin;
	const isText = kind === DocumentKind.name;
	const [named = 1, lines = 0] = useRoom(id, "1 0", (size, from) => {
		const has = noteOn(size, from, { corner: measures().corners[corner], name: name.length });
		return `${has.named} ${has.lines}`;
	})
		.split(" ")
		.map(Number);
	return (
		<>
			<HeldHead id={id} isBrief={isBrief} name={name} named={isText ? named : ALONE} sign={<PinIcon kind={kind} />}>
				{end}
			</HeldHead>
			{isText && !isBrief && lines > 0 ? (
				<div className={styles.begins} data-comes="" style={{ "--lines": lines } as CSSProperties}>
					<NoteStart note={pin} />
				</div>
			) : null}
		</>
	);
}
/** The name of what has nothing else to say goes on in so many lines. */
const ALONE = 3;

/** What stands in the last place of a list that has no room for all: `more` that aren't shown, in the colour of what they need. */
const More = ({ more, tone }: { readonly more: number; readonly tone?: string | undefined }) => (
	<li data-more="" data-tone={tone}>
		and {more} more
	</li>
);

interface Held {
	readonly id: string;
	readonly name: string;
	readonly isBrief: boolean;
	/** Whose corner it has. */
	readonly corner: "card" | "cell";
}

/** Rows as high as each other, which fill the card: `lines` of words have room in each below its name. */
const Filling = ({
	of,
	lines,
	children,
}: {
	readonly of: "notes" | "agents";
	readonly lines: number;
	readonly children: ReactNode;
}) => (
	<ul className={styles.rows} data-comes="" data-of={of} style={{ "--lines": lines } as CSSProperties}>
		{children}
	</ul>
);

/** A cell's name and who is in it, those first who need one: in rows, or by their faces alone where those have no room. */
export function CellHeld({ id, name, isBrief, corner, members }: Held & { readonly members: readonly Agent[] }) {
	const { rows, lines } = useRows(id, { corner, of: "agents", many: members.length });
	const high = useHigh(id);
	const ids = useMemo(() => members.map((agent) => agent.id), [members]);
	const does = useCellDoing(ids);
	const pill = cellPill(does, members.length);
	const inOrder = useByUrgency(ids);
	const left = rows > 0 ? inOrder.slice(rows) : [];
	const { tone } = useCellDoing(left);
	const shown = inOrder
		.slice(0, inOrder.length - left.length)
		.flatMap((each) => members.find((agent) => agent.id === each) ?? []);
	return (
		<>
			<HeldHead holds={true} id={id} isAlone={rows === 0} isBrief={isBrief} name={name} sign={<CellIcon />}>
				{members.length === 0 ? null : (
					<PillView brief={true} fresh={does.tone === "answered"} pill={pill} title={pill.word} />
				)}
			</HeldHead>
			{rows > 0 && !isBrief ? (
				<Filling lines={lines} of="agents">
					{shown.map((agent) => (
						<Member agent={agent} key={agent.id} lines={lines} />
					))}
					{left.length === 0 ? null : <More more={left.length} tone={tone} />}
				</Filling>
			) : null}
			{rows === 0 && !isBrief && high === "full" ? (
				<ul className={styles.faces}>
					{shown.map((agent) => (
						<li key={agent.id} title={agent.name}>
							<MemberFace id={agent.id} />
						</li>
					))}
				</ul>
			) : null}
		</>
	);
}

const MemberFace = ({ id }: Pick<Agent, "id">) => <FaceOf id={id} tone={useDoing(id).tone} />;

/** `data-row`: what a press on it opens, where it is high enough for a finger. */
const Member = memo(function MemberView({ agent, lines }: { readonly agent: Agent; readonly lines: number }) {
	const { id, name } = agent;
	const does = useDoing(id);
	return (
		<li data-row={id} data-tone={does.tone} title={name}>
			<strong className={styles.called}>
				<FaceOf id={id} tone={does.tone} />
				<span>{name}</span>
				<StatusPill brief={true} does={does} id={id} now="" />
			</strong>
			{lines === 0 ? null : <MemberSays agent={agent} />}
		</li>
	);
});
/** What it does is asked for only where there is room to say it. */
function MemberSays({ agent }: { readonly agent: Agent }) {
	const says = useSaysInRow(agent, useDoing(agent.id));
	return (
		<>
			<GlanceFeed id={agent.id} />
			<p className={styles.says}>{says}</p>
		</>
	);
}

/** A group's name and its notes; where those have no room, how many they are. */
export function GroupHeld({ id, name, isBrief, corner, notes }: Held & { readonly notes: readonly Pin[] }) {
	const { rows, lines } = useRows(id, { corner, of: "notes", many: notes.length });
	const isWide = useWide(id);
	const more = notes.length - rows;
	return (
		<>
			<HeldHead holds={true} id={id} isAlone={rows === 0} isBrief={isBrief} name={name} sign={<NotesIcon />}>
				{isWide ? <small>{rows === 0 ? counted(notes.length, "note") : notes.length}</small> : null}
			</HeldHead>
			{rows === 0 || isBrief ? null : (
				<Filling lines={lines} of="notes">
					{notes.slice(0, rows).map((note) => (
						<Note key={note.id} lines={lines} note={note} />
					))}
					{more === 0 ? null : <More more={more} />}
				</Filling>
			)}
		</>
	);
}

const Note = memo(function NoteView({ note, lines }: { readonly note: Pin; readonly lines: number }) {
	const { id, kind, name, tint } = note;
	return (
		<li data-row={id} data-tint={tint} title={plainWords(name)}>
			<strong className={styles.called}>
				<PinIcon kind={kind} />
				<span>{plainWords(name)}</span>
			</strong>
			{lines === 0 ? null : <NoteStart note={note} />}
		</li>
	);
});
/** What a note begins with, in words. `undefined`: it isn't known, or is no text: a board, a widget. */
export function useBeginning({ kind, thing }: Pick<Pin, "kind" | "thing">): string | undefined {
	const { workspace } = useStill();
	const words = useStart(workspace, kind === DocumentKind.name ? thing : undefined);
	return words === "" ? "Nothing in it yet" : words;
}
/** The same, asked for only where there is room to say it. The place is there before the words are. */
const NoteStart = ({ note }: { readonly note: Pin }) => <p className={styles.says}>{useBeginning(note)}</p>;
