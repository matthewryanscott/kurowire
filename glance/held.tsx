// A card that isn't an agent's, as one sees it from afar, on a desk and on a phone: its sign and its name, and of one that holds
// several who or what that is, in rows that fill it: a note with its beginning, an agent with what it does. What has no room for a
// row is counted.

import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { type CSSProperties, memo, type ReactNode, useMemo } from "react";
import { cellPill, useByUrgency, useCellDoing } from "../cells/cell-doing.ts";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { type Doing, useDoing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { PinIcon } from "../parts/pin-icon.tsx";
import type { Agent, Pin } from "../shapes.ts";
import { useStart } from "../starts/held.ts";
import { briefOn, facesOn, noteOn, STACK } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { counted, plainWords } from "../words.ts";
import { FaceOf } from "./face.tsx";
import { GlanceFeed } from "./feed.tsx";
import styles from "./held.module.css";
import { PillView, StatusPill } from "./pill.tsx";
import { useQuestion } from "./question.ts";
import { useHigh, useRoom, useRows, useWide } from "./room.ts";
import { useSaysInRow } from "./says.ts";

/** Its sign and its name: beside each other where both have room, else one below the other. */
export function HeldHead({
	id,
	name,
	sign,
	isBrief,
	corner = "card",
	lower = 0,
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
	readonly corner?: Held["corner"];
	/** How much lower than its place the card is. */
	readonly lower?: number;
	/** Whether what it holds has no room below it. */
	readonly isAlone?: boolean;
	/** In how many lines its name stands beside its sign. Where there is room for that alone it has as many as fit. */
	readonly named?: number;
	/** Whether it is over what the card holds: then it is larger than the names of that. */
	readonly holds?: boolean;
	/** What stands at its end. */
	readonly children?: ReactNode;
}) {
	const isWide = useWide(id);
	const brief = useRoom(id, 1, ({ w, h }, from) => briefOn({ w, h: h - lower }, from, measures().corners[corner]));
	const isLow = useHigh(id) === "flat";
	// Too low for one below the other, as with large letters.
	const isFlat = isBrief ? brief === 0 : isLow;
	const end = isFlat ? null : children;
	const lines = isBrief ? Math.max(1, brief) : named;
	return (
		<header
			className={styles.head}
			data-alone={flag(isAlone)}
			data-below={flag((isAlone || !isWide) && !isFlat)}
			data-holds={flag(holds)}
			data-wraps={flag(named > 1 && isWide && !isFlat)}
			style={{ "--named": lines } as CSSProperties}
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
	const beside = isBrief ? null : end;
	const [named = 1, lines = 0] = useRoom(id, "1 0", (size, from) => {
		const has = noteOn(size, from, { corner: measures().corners[corner], name: name.length });
		return `${has.named} ${has.lines}`;
	})
		.split(" ")
		.map(Number);
	return (
		<>
			<HeldHead
				corner={corner}
				id={id}
				isBrief={isBrief}
				name={name}
				named={isText ? named : ALONE}
				sign={<PinIcon kind={kind} />}
			>
				{beside}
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

/** A cell's name and who is in it, in the order it has near: in rows, or by their faces alone where those have no room. */
export function CellHeld({ id, name, isBrief, corner, members }: Held & { readonly members: readonly Agent[] }) {
	const { named, rows, lines, isBeside } = useRows(id, { corner, name, of: "agents", many: members.length });
	const ids = useMemo(() => members.map((agent) => agent.id), [members]);
	const does = useCellDoing(ids);
	const pill = cellPill(does, members.length);
	// Where not all have room, who needs one or is at work is among them.
	const inOrder = useByUrgency(ids);
	const left = rows > 0 ? inOrder.slice(rows) : [];
	const { tone } = useCellDoing(left);
	const shown = members.filter((agent) => !left.includes(agent.id));
	return (
		<>
			<HeldHead
				corner={corner}
				holds={true}
				id={id}
				isAlone={rows === 0}
				isBrief={isBrief}
				name={name}
				named={named}
				sign={<CellIcon />}
			>
				{members.length === 0 ? null : (
					<PillView brief={true} fresh={does.tone === "answered"} pill={pill} title={pill.word} />
				)}
			</HeldHead>
			{rows > 0 && !isBrief ? (
				<Filling lines={lines} of="agents">
					{shown.map((agent) => (
						<Member agent={agent} isBeside={isBeside} key={agent.id} lines={lines} />
					))}
					{left.length === 0 ? null : <More more={left.length} tone={tone} />}
				</Filling>
			) : null}
			{rows === 0 && !isBrief ? <Faces corner={corner} id={id} members={shown} /> : null}
		</>
	);
}

/** All of a cell's agents by their faces, and how many more there are where not all have room. */
function Faces({ id, corner, members }: Pick<Held, "id" | "corner"> & { readonly members: readonly Agent[] }) {
	const room = useRoom(id, 0, (size, from) => facesOn(size, from, measures().corners[corner]));
	const fit = members.length > room ? Math.max(0, room - 1) : members.length;
	return room === 0 ? null : (
		<ul className={styles.faces}>
			{members.slice(0, fit).map((agent) => (
				<li key={agent.id} title={agent.name}>
					<MemberFace id={agent.id} />
				</li>
			))}
			{fit === members.length ? null : <li>+{members.length - fit}</li>}
		</ul>
	);
}
const MemberFace = ({ id }: Pick<Agent, "id">) => <FaceOf id={id} tone={useDoing(id).tone} />;

/** `data-row`: what a press on it opens, where it is high enough for a finger. What it does stands below its name, or beside that. */
const Member = memo(function MemberView({
	agent,
	lines,
	isBeside,
}: {
	readonly agent: Agent;
	readonly lines: number;
	readonly isBeside: boolean;
}) {
	const { id, name } = agent;
	const does = useDoing(id);
	return (
		<li data-row={id} data-tone={does.tone} title={name}>
			<strong className={styles.called} data-beside={flag(isBeside)}>
				<FaceOf id={id} tone={does.tone} />
				<span>{name}</span>
				{isBeside ? (
					<small className={styles.beside}>
						<MemberSays agent={agent} does={does} />
					</small>
				) : null}
				<StatusPill brief={true} does={does} id={id} now="" />
			</strong>
			{lines === 0 ? null : (
				<p className={styles.says}>
					<MemberSays agent={agent} does={does} />
				</p>
			)}
		</li>
	);
});
/** What it does, asked for only where there is room to say it. */
const MemberSays = ({ agent, does }: { readonly agent: Agent; readonly does: Doing }) => (
	<>
		<GlanceFeed id={agent.id} />
		{does.tone === "needs" ? <Asks agent={agent} does={does} /> : <Says agent={agent} does={does} />}
	</>
);
const Asks = ({ agent, does }: { readonly agent: Agent; readonly does: Doing }) => useQuestion(agent, does);
const Says = ({ agent, does }: { readonly agent: Agent; readonly does: Doing }) => useSaysInRow(agent, does);

/** A group's name and its notes; where those have no room, how many they are. */
export function GroupHeld({ id, name, isBrief, corner, notes }: Held & { readonly notes: readonly Pin[] }) {
	const { named, rows, lines } = useRows(id, { corner, name, of: "notes", many: notes.length });
	const more = notes.length - rows;
	return (
		<>
			<HeldHead
				corner={corner}
				holds={true}
				id={id}
				isAlone={rows === 0}
				isBrief={isBrief}
				lower={STACK}
				name={name}
				named={named}
				sign={<NotesIcon />}
			>
				{isBrief ? null : <small>{rows === 0 ? counted(notes.length, "note") : notes.length}</small>}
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
