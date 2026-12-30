// Asks before cards leave the grid, always: which they are, what becomes of them, what ends with that, and what brings them
// back. A press or a key may have gone where it wasn't meant to.

import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { isDocument, removal } from "../grid/leaving-steps.ts";
import { type Data, useKurowire } from "../kurowire.ts";
import { usePhone } from "../phone/form.ts";
import { RunEnds, useEndRuns } from "../runs/ends.tsx";
import type { Agent } from "../shapes.ts";
import { agentsIn, type Stake, stakeOf } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { firstOf, listed } from "../words.ts";
import { Ask } from "./ask.tsx";
import { LeaveEnds, useFoldersAfter, wordsFor } from "./ends.tsx";
import { Toggle } from "./frame.tsx";

type Back = "Undo" | "Redo";
const NOBODY: readonly Agent[] = [];
/** From how many cards on it is said first that they are many. */
const MANY = 4;

export function RemoveDialog({
	ids,
	archive,
	back = "Undo",
	goesBack = false,
	yes,
	onClose,
}: {
	readonly ids: readonly string[];
	/** Whether the agents' sessions are put away; else they are kept, and go on. */
	readonly archive: boolean;
	readonly back?: Back;
	/** Whether some came from other projects, and move back there. */
	readonly goesBack?: boolean;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { acts, data, statuses } = useKurowire();
	useStatuses(statuses);
	const agents = agentsIn(data, ids);
	const of = agents.map(({ id }) => id);
	const [also, setAlso] = useState(false);
	const endRuns = useEndRuns(of);
	const after = useFoldersAfter(archive ? NOBODY : agents);
	const now = removal(data, ids);
	const [asked] = useState(now);
	const isOver = now.gone.length === 0;
	const { name, notesOnly, cards } = isOver ? asked : now;
	const { pins, cells } = now.back;
	const lost = lostWith(stakeOf({ data, statuses }, agents), archive);
	const isKept = notesOnly || !archive;
	const whom = cards > 1 ? "all of it" : name;
	const does = isKept
		? { title: `Take ${name} off the grid?`, icon: <Does.TakeOff />, yes: `Take ${name} off` }
		: { title: `Remove ${name}?`, icon: <Does.Delete />, yes: `Remove ${name}` };
	return (
		<Ask
			{...does}
			ends={!isKept || lost.length > 0}
			looking={after === undefined}
			name="remove"
			onClose={onClose}
			onYes={() => {
				onClose();
				if (also) {
					void acts.run(endRuns);
				}
				yes();
			}}
			over={isOver ? `Somebody took ${name} off the grid meanwhile.` : undefined}
		>
			<Which data={data} ids={now.gone} />
			<ul>
				{agents.length === 0 ? null : (
					<>
						<LeaveEnds after={after} agents={agents} archive={archive} />
						<li>{archive ? wordsFor(agents).away : wordsFor(agents).kept}</li>
					</>
				)}
				{cells.length === 0 ? null : <li>{cellWords(cells.length)}</li>}
				{pins.length === 0 ? null : <li>{pinWords(pins, notesOnly)}</li>}
				{goesBack ? <li>Those that moved here from another project move back there.</li> : null}
			</ul>
			<RunEnds also={also} ids={of} onAlso={setAlso} />
			<Keeps agents={agents.length} archive={archive} back={back} ids={ids} />
			<p>
				{back} puts {whom} back on the grid{asWas(data, agents)}
				{lost.length === 0 ? "" : `, but not ${listed(lost)}`}
				{agents.length === 0
					? ", as long as this page is open."
					: `. Put on again by hand, you would have to set all of that up anew. ${back} is there as long as this page is open.`}
			</p>
		</Ask>
	);
}

/** Whether the sessions stay, on a phone, whose menu has one row for both. Turned, the other of the two is asked in its place. */
function Keeps({
	ids,
	archive,
	agents,
	back,
}: {
	readonly ids: readonly string[];
	readonly archive: boolean;
	readonly agents: number;
	readonly back: Back;
}) {
	const { acts } = useKurowire();
	const isPhone = usePhone();
	return isPhone && agents > 0 && back === "Undo" ? (
		<Toggle
			checked={!archive}
			hint={agents === 1 ? "It goes on in Pi, off the grid" : "They go on in Pi, off the grid"}
			label={agents === 1 ? "Keep the session" : "Keep the sessions"}
			name="keep-session"
			onChange={(keeps) => acts.remove(ids, !keeps)}
		/>
	) : null;
}

/** What no undo brings back of what goes with agents that have this at stake. */
const lostWith = ({ working, had, gave, daemons }: Stake, archive: boolean): readonly string[] => [
	...(archive && working.length > 0 ? ["the work under way"] : []),
	...(had.length + gave.length > 0 ? ["the tasks"] : []),
	...(daemons.length > 0 ? [daemons.length === 1 ? "the daemon" : "the daemons"] : []),
];

/** Which cards go, by their names, where there are several; of many, or of all in a sector, that comes first of all. */
function Which({
	data: { agents, cells, pins, sectors },
	ids,
}: {
	readonly data: Data;
	readonly ids: readonly string[];
}) {
	const going = [...cells, ...agents, ...pins].filter(({ id }) => ids.includes(id));
	if (going.length < 2) {
		return null;
	}
	const names = firstOf(going.map(({ name }) => name));
	const left = sectors.filter(({ id }) => {
		const there = agents.filter(({ sector }) => sector === id);
		return there.length > 1 && there.every((agent) => ids.includes(agent.id));
	});
	if (left.length === 0 && going.length < MANY) {
		return <p>{names}.</p>;
	}
	return (
		<p data-kurowire-many="">
			<strong>
				{left.length === 0
					? "These all go at once"
					: `This leaves no agent in ${listed(left.map(({ name }) => name))}. These go`}
				: {names}.
			</strong>
		</p>
	);
}

const cellWords = (count: number) =>
	count === 1
		? "The cell goes with its goal, its lead and its uplinks."
		: "The cells go with their goals, their leads and their uplinks.";

function pinWords(pins: Data["pins"], alone: boolean): string {
	if (!pins.every(isDocument)) {
		return "What the cards show stays in the project.";
	}
	if (pins.length > 1) {
		return "The notes' documents stay in the project.";
	}
	return alone ? "Its document stays in the project." : "The note's document stays in the project.";
}

/** What `agents` have again as they are put back. */
function asWas({ cells }: Data, agents: readonly Agent[]): string {
	const one = agents.length === 1;
	const led = cells.filter(({ spawner }) => agents.some(({ id }) => id === spawner)).map(({ name }) => name);
	const has = [
		`${one ? "its role" : "their roles"}`,
		`${one ? "its" : "their"} uplinks`,
		...(agents.some(({ operator }) => operator) ? [one ? "its rights as an operator" : "who is an operator"] : []),
		...(led.length > 0 ? [`the lead of ${firstOf(led)}`] : []),
	];
	return agents.length === 0 ? " with all uplinks" : ` as before, with ${listed(has)}`;
}

/** Cells that go while their agents stay, in the words of `stay`. */
export function DissolveDialog({
	ids,
	stay,
	back = "Undo",
	yes,
	onClose,
}: {
	readonly ids: readonly string[];
	readonly stay: string;
	readonly back?: Back;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { data } = useKurowire();
	const now = data.cells.filter(({ id }) => ids.includes(id));
	const [asked] = useState(now);
	const cells = now.length === 0 ? asked : now;
	const name = cells.length === 1 ? listed(cells.map((cell) => cell.name)) : `${cells.length} cells`;
	const members = data.agents.filter(({ cell }) => cell !== null && ids.includes(cell));
	return (
		<Ask
			ends={false}
			name="dissolve"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			over={now.length === 0 ? `Somebody took ${name} off the grid meanwhile.` : undefined}
			title={`Dissolve ${name}?`}
			icon={<Does.TakeOff />}
			yes={`Dissolve ${name}`}
		>
			<Which data={data} ids={now.map(({ id }) => id)} />
			<ul>
				{members.length === 0 ? null : (
					<li>
						{firstOf(members.map((agent) => agent.name))} {members.length === 1 ? "stays" : "stay"} on the grid,{" "}
						{stay}, and {members.length === 1 ? "goes" : "go"} on with what{" "}
						{members.length === 1 ? "it does" : "they do"}.
					</li>
				)}
				<li>{cellWords(cells.length)}</li>
			</ul>
			<p>
				{back} puts {name} back with all of that and who was in it, as long as this page is open.
			</p>
		</Ask>
	);
}
