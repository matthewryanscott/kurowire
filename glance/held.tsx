// A card that isn't an agent's, as one sees it from afar, on a desk and on a phone: its sign and its name, and of one that holds
// several who or what that is, in rows, each whole. What has no room for a row is counted.

import { DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import { memo, type ReactNode, useMemo } from "react";
import { cellPill, useByUrgency, useCellDoing } from "../cells/cell-doing.ts";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { useDoing } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import type { Agent, Pin } from "../shapes.ts";
import { counted, plainWords } from "../words.ts";
import { FaceOf } from "./face.tsx";
import styles from "./held.module.css";
import { PillView, StatusPill } from "./pill.tsx";
import { useHigh, useRows, useWide } from "./room.ts";

/** Its sign and its name: beside each other where both have room, else one below the other. */
export function HeldHead({
	id,
	name,
	sign,
	isBrief,
	isAlone = false,
	wraps = false,
	children,
}: {
	readonly id: string;
	readonly name: string;
	readonly sign: ReactNode;
	/** Whether there is room for no more than its name. */
	readonly isBrief: boolean;
	/** Whether what it holds has no room below it. */
	readonly isAlone?: boolean;
	/** Whether its name may go on in a second and a third line beside its sign: a note has nothing else to say from there. */
	readonly wraps?: boolean;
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
			data-wraps={flag(wraps && isWide && !isFlat)}
		>
			{sign}
			<strong>{plainWords(name)}</strong>
			{end}
		</header>
	);
}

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

/** A cell's name and who is in it, those first who need one: in rows, or by their faces alone where those have no room. */
export function CellHeld({ id, name, isBrief, corner, members }: Held & { readonly members: readonly Agent[] }) {
	const rows = useRows(id, { corner, of: "agents", many: members.length });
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
			<HeldHead id={id} isAlone={rows === 0} isBrief={isBrief} name={name} sign={<CellIcon />}>
				{members.length === 0 ? null : (
					<PillView brief={true} fresh={does.tone === "answered"} pill={pill} title={pill.word} />
				)}
			</HeldHead>
			{isBrief || (rows === 0 && high !== "full") ? null : (
				<ul className={rows === 0 ? styles.faces : styles.rows} data-of="agents">
					{shown.map((agent) => (
						<Member agent={agent} key={agent.id} />
					))}
					{left.length === 0 ? null : <More more={left.length} tone={tone} />}
				</ul>
			)}
		</>
	);
}

const Member = memo(function MemberView({ agent: { id, name } }: { readonly agent: Agent }) {
	const does = useDoing(id);
	return (
		<li title={name}>
			<FaceOf id={id} tone={does.tone} />
			<span>{name}</span>
			<StatusPill brief={true} does={does} id={id} now="" />
		</li>
	);
});

/** A group's name and its notes; where those have no room, how many they are. */
export function GroupHeld({ id, name, isBrief, corner, notes }: Held & { readonly notes: readonly Pin[] }) {
	const rows = useRows(id, { corner, of: "notes", many: notes.length });
	const isWide = useWide(id);
	const more = notes.length - rows;
	return (
		<>
			<HeldHead id={id} isAlone={rows === 0} isBrief={isBrief} name={name} sign={<NotesIcon />}>
				{isWide ? <small>{rows === 0 ? counted(notes.length, "note") : notes.length}</small> : null}
			</HeldHead>
			{rows === 0 || isBrief ? null : (
				<ul className={styles.rows} data-comes="">
					{notes.slice(0, rows).map((note) => (
						<li key={note.id}>
							<DescriptionIcon />
							<span>{plainWords(note.name)}</span>
						</li>
					))}
					{more === 0 ? null : <More more={more} />}
				</ul>
			)}
		</>
	);
}
