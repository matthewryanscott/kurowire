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
import { useHigh, useName, useRoom, useRows, useWide } from "./room.ts";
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
	const said = plainWords(name);
	const yields = children === undefined || children === null;
	const brief = useRoom(id, 1, ({ w, h }, from) =>
		briefOn({ w, h: h - lower }, from, {
			corner: measures().corners[corner],
			name: said,
			above: "sign",
			yields,
		}),
	);
	// Too low for one below the other, as with large letters.
	const isFlat = isBrief && brief === 0;
	const lines = isBrief ? Math.max(1, Math.abs(brief)) : named;
	const before = isBrief && brief < 0 ? null : sign;
	const end = isFlat ? null : children;
	const isBelow = (isAlone || isBrief || !isWide) && !isFlat;
	const isPlain = end === null || end === undefined;
	const how = (isBelow && (isBrief ? "alone" : "below")) || (isPlain ? "beside" : "beside both");
	const { by, words } = useName(id, said, corner, how);
	return (
		<header
			className={styles.head}
			data-alone={flag(isAlone)}
			data-below={flag(isBelow)}
			data-brief={flag(isBrief)}
			data-holds={flag(holds && !isBrief)}
			data-plain={flag(isPlain)}
			data-wraps={flag(named > 1 && isWide && !isBrief)}
			style={{ "--named": lines, "--by": by } as CSSProperties}
		>
			{before}
			<strong>{words}</strong>
			{end}
		</header>
	);
}

/** Whether card `id` has room for its name alone: seen from so far away, or `isAlone` there and low. */
const useBrief = (id: string, isBrief: boolean, isAlone: boolean): boolean => {
	const isLow = useHigh(id) === "flat";
	return isBrief || (isAlone && isLow);
};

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
		const has = noteOn(size, from, { corner: measures().corners[corner], name });
		return `${has.named} ${has.lines}`;
	})
		.split(" ")
		.map(Number);
	const isName = useBrief(id, isBrief, lines === 0);
	const beside = isName ? null : end;
	return (
		<>
			<HeldHead
				corner={corner}
				id={id}
				isBrief={isName}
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
	const room = useRoom(id, 0, (size, from) => facesOn(size, from, measures().corners[corner]));
	const faces = members.length > room ? Math.max(0, room - 1) : members.length;
	const left = inOrder.slice(rows > 0 ? rows : faces);
	const { tone } = useCellDoing(left);
	const shown = members.filter((agent) => !left.includes(agent.id));
	const isName = useBrief(id, isBrief, rows === 0 && room === 0);
	return (
		<>
			<HeldHead
				corner={corner}
				holds={true}
				id={id}
				isAlone={rows === 0}
				isBrief={isName}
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
			{rows === 0 && !isBrief && room > 0 ? <Faces members={shown} more={left.length} /> : null}
		</>
	);
}

/** A cell's agents by their faces, and how many more there are where not all have room. */
const Faces = ({ members, more }: { readonly members: readonly Agent[]; readonly more: number }) => (
	<ul className={styles.faces}>
		{members.map((agent) => (
			<li key={agent.id} title={agent.name}>
				<MemberFace id={agent.id} />
			</li>
		))}
		{more === 0 ? null : <li>+{more}</li>}
	</ul>
);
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
	const { named, rows, lines, isCounted } = useRows(id, { corner, name, of: "notes", many: notes.length });
	const more = notes.length - rows;
	const isName = useBrief(id, isBrief, rows === 0);
	return (
		<>
			<HeldHead
				corner={corner}
				holds={true}
				id={id}
				isAlone={rows === 0}
				isBrief={isName}
				lower={STACK}
				name={name}
				named={named}
				sign={<NotesIcon />}
			>
				{isName || !isCounted ? null : <small>{rows === 0 ? counted(notes.length, "note") : notes.length}</small>}
			</HeldHead>
			{rows === 0 || isName ? null : (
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
