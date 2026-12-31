// With whom an agent, a cell or a note is linked, on a phone, where no line is drawn from one to the other with a finger:
// everybody of its sector with a tick at those. A press links them or cuts the uplink.

import { CheckIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { loosePins } from "../board/spots.ts";
import { groupWith, linkedAs, sameLink } from "../board.ts";
import { Frame } from "../dialogs/frame.tsx";
import { FaceOf } from "../glance/face.tsx";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { Kuro } from "../kuro.tsx";
import shared from "../kurowire.module.css";
import { type Data, roleOf, useDoing, useKurowire } from "../kurowire.ts";
import { PinIcon } from "../parts/pin-icon.tsx";
import type { Agent, Pin } from "../shapes.ts";
import type { Facts } from "./facts.ts";
import { LongList } from "./long.tsx";
import { Heading, Row, Rows } from "./row.tsx";
import styles from "./uplinks.module.css";

/** What can be at the other end of an uplink. */
interface End {
	readonly id: string;
	readonly name: string;
	readonly line: string | undefined;
	readonly icon: "cell" | "group" | { readonly pin: Pin["kind"] } | { readonly agent: Agent };
}

/** All that `id` can be linked with: whoever and whatever stands in its sector, and what it is linked with elsewhere. */
function endsFor(data: Data, id: string): readonly End[] {
	const isNote = data.pins.some((pin) => pin.id === id) || data.groups.some((group) => group.id === id);
	const all = [...data.agents, ...data.cells, ...data.groups, ...data.pins];
	const sector = all.find((each) => each.id === id)?.sector;
	const isLinked = (other: string) => data.links.some((link) => sameLink(link, id, other));
	const isEnd = (other: { readonly id: string; readonly sector: string }) =>
		other.id !== id && (other.sector === sector || isLinked(other.id));
	const whereOf = (other: { readonly sector: string }) =>
		other.sector === sector ? undefined : data.sectors.find((each) => each.id === other.sector)?.name;
	return [
		...data.agents.filter(isEnd).map(
			(agent): End => ({
				id: agent.id,
				name: agent.name,
				line: whereOf(agent) ?? roleOf(agent),
				icon: { agent },
			}),
		),
		...data.cells.filter(isEnd).map(
			(cell): End => ({
				id: cell.id,
				name: cell.name,
				line: whereOf(cell) ?? (cell.goal || undefined),
				icon: "cell",
			}),
		),
		// A note tells no note anything.
		...(isNote
			? []
			: [
					...data.groups
						.filter(isEnd)
						.map((group): End => ({ id: group.id, name: group.name, line: whereOf(group), icon: "group" })),
					...loosePins(data)
						.filter(isEnd)
						.map((pin): End => ({ id: pin.id, name: pin.name, line: whereOf(pin), icon: { pin: pin.kind } })),
				]),
	];
}

export function UplinksSheet({ id: asked, onClose }: { readonly id: string; readonly onClose: () => void }) {
	const { acts, data } = useKurowire();
	// A note in a group is linked as that is.
	const id = linkedAs(data, asked);
	const isLinked = (other: string) => data.links.some((link) => sameLink(link, id, other));
	/** Those it was linked with as this opened stand first, for as long as it is open: no row goes from under a finger. */
	const [first] = useState(
		() =>
			new Set(
				endsFor(data, id)
					.filter((end) => isLinked(end.id))
					.map((end) => end.id),
			),
	);
	const all = endsFor(data, id);
	const agent = data.agents.find((each) => each.id === id);
	const name =
		[...data.agents, ...data.cells, ...data.groups, ...data.pins].find((each) => each.id === id)?.name ?? "";
	const rowOf = (end: End, told?: (agent: Agent) => Facts) => {
		const is = isLinked(end.id);
		return (
			<li key={end.id}>
				<Row
					end={
						<span aria-hidden="true" className={styles.tick} data-on={is ? "" : undefined}>
							<CheckIcon />
						</span>
					}
					handle={{ "data-kurowire-uplink": end.name }}
					icon={<EndIcon of={end.icon} told={told} />}
					isOn={is}
					line={end.line}
					name={end.name}
					onPress={() => (is ? acts.unlink(id, end.id) : acts.link(id, end.id))}
				/>
			</li>
		);
	};
	const [linked, others] = [all.filter((end) => first.has(end.id)), all.filter((end) => !first.has(end.id))];
	return (
		<Frame name="uplinks" onClose={onClose} title={`${name}'s uplinks`}>
			<p className={shared.muted}>
				{agent?.operator === true
					? "An operator reaches everyone anyway. An uplink shows whom it works with."
					: "They can give each other tasks and messages, or read and write the note."}
			</p>
			{groupWith(data, asked) === undefined ? null : (
				<p className={shared.muted}>The notes of a group are linked as one.</p>
			)}
			<Rows>
				{linked.length === 0 ? null : <Heading count={linked.length}>Linked</Heading>}
				<LongList draw={rowOf} rows={linked} />
				{others.length === 0 || linked.length === 0 ? null : <Heading count={others.length}>Others</Heading>}
				<LongList after={linked.length} draw={rowOf} rows={others} />
			</Rows>
			{all.length === 0 ? <p className={shared.muted}>There is nobody else in this sector.</p> : null}
		</Frame>
	);
}

function EndIcon({ of, told }: { readonly of: End["icon"]; readonly told: ((agent: Agent) => Facts) | undefined }) {
	if (of === "cell") {
		return <CellIcon />;
	}
	if (of === "group") {
		return <NotesIcon />;
	}
	if ("pin" in of) {
		return <PinIcon kind={of.pin} />;
	}
	return told === undefined ? <Face agent={of.agent} /> : <Kuro mood={told(of.agent).mood} />;
}
const Face = ({ agent: { id } }: { readonly agent: Agent }) => <FaceOf id={id} tone={useDoing(id).tone} />;
