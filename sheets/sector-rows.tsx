// The sectors as rows of a sheet: each with what goes on there and how its branch stands. A press goes there. What else one
// does with a sector stands beside it.

import { Button, IconButton } from "@earendil-works/elanor-react";
import { AddIcon, CheckIcon, HomeIcon, MoreHorizIcon } from "@earendil-works/pi-roam/v1/web";
import { SectorIcon } from "../icons.tsx";
import { useKurowire } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { useTold } from "../rail/sector-words.tsx";
import type { Line } from "../rail/story.ts";
import type { GitState, Sector } from "../shapes.ts";
import { counted } from "../words.ts";
import { Row, Rows } from "./row.tsx";
import styles from "./where.module.css";

export function SectorRows({ onClose }: { readonly onClose: () => void }) {
	const { acts, data, mayEdit, sector } = useKurowire();
	return (
		<Rows>
			{data.sectors.map((each) => (
				<SectorRow
					isHere={each.id === sector}
					key={each.id}
					onPick={() => {
						onClose();
						acts.show(each.id);
					}}
					sector={each}
				/>
			))}
			{mayEdit ? (
				<Row
					handle={{ "data-kurowire-new-sector": "" }}
					icon={<AddIcon />}
					line="Another grid of this project, with a branch of its own if you like"
					name="New sector"
					onPress={() => acts.open({ kind: "sector" })}
				/>
			) : null}
		</Rows>
	);
}

/** Those one can move something to that is in `from`. */
export const OtherSectors = ({
	from,
	onPick,
}: {
	readonly from: string;
	readonly onPick: (sector: string) => void;
}) => {
	const { data } = useKurowire();
	return (
		<Rows>
			{data.sectors
				.filter(({ id, state }) => id !== from && state === "ready")
				.map((each) => (
					<SectorRow isPlain={true} key={each.id} onPick={() => onPick(each.id)} sector={each} />
				))}
		</Rows>
	);
};

function SectorRow({
	sector,
	isHere = false,
	isPlain = false,
	onPick,
}: {
	readonly sector: Sector;
	readonly isHere?: boolean;
	/** Whether there is nothing else to do with it. */
	readonly isPlain?: boolean;
	readonly onPick: () => void;
}) {
	const { mayEdit } = useKurowire();
	const { name, hue, kind, state } = sector;
	const { git, lines, mark } = useTold(sector);
	const isMerged = mark === "merged";
	return (
		<div className={styles.sector} data-hue={hue} data-merged={flag(isMerged)}>
			<Row
				end={isHere ? <CheckIcon /> : undefined}
				handle={{ "data-kurowire-show-sector": name }}
				icon={kind === "core" ? <HomeIcon /> : <SectorIcon />}
				isHere={isHere}
				line={
					<>
						<Goes line={lines[0]} />
						<Branch git={git} isMerged={isMerged} sector={sector} />
					</>
				}
				name={name}
				onPress={onPick}
			/>
			{mayEdit && !isPlain && kind !== "core" && state === "ready" ? (
				<Does git={isMerged ? undefined : git} sector={sector} />
			) : null}
		</div>
	);
}

/** What goes on there. */
const Goes = ({ line }: { readonly line: Line | undefined }) => (
	<>
		{line === undefined || line.lead === "" ? null : (
			<b className={line.kind === "ready" ? styles.ready : styles.asks}>{line.lead} </b>
		)}
		{line?.text || "Nobody here yet"}
	</>
);

/** What one can do with it: merge it, once there is something to, and all else. */
function Does({
	sector: { id, name, kind },
	git,
}: {
	readonly sector: Sector;
	/** How its branch stands; `undefined`: that isn't known, or it is merged. */
	readonly git: GitState | undefined;
}) {
	const { acts } = useKurowire();
	const { ahead = 0, dirty = 0 } = git ?? {};
	return (
		<>
			{kind === "worktree" && ahead + dirty > 0 ? (
				<Button
					className={styles.merge}
					data-kurowire-merge={name}
					density="default"
					hierarchy={ahead > 0 ? "primary" : "secondary"}
					onClick={() => acts.open({ kind: "merge", sector: id })}
				>
					Merge…
				</Button>
			) : null}
			<IconButton
				aria-label={`What one can do with ${name}`}
				className={styles.dots}
				data-kurowire-sector-menu={name}
				density="default"
				onClick={() => acts.open({ kind: "card", id })}
			>
				<MoreHorizIcon />
			</IconButton>
		</>
	);
}

/** Its branch, and what is to be merged of it. */
function Branch({
	sector: { branch, kind },
	git,
	isMerged,
}: {
	readonly sector: Sector;
	readonly git: GitState | undefined;
	readonly isMerged: boolean;
}) {
	if (kind !== "worktree" || isMerged) {
		return null;
	}
	const { ahead = 0, dirty = 0 } = git ?? {};
	const facts = [
		...(ahead > 0 ? [`${counted(ahead, "commit")} to merge`] : []),
		...(dirty > 0 ? [`${counted(dirty, "file")} not committed`] : []),
	];
	return (
		<>
			<br />
			<code className={styles.branch}>{branch}</code>
			{facts.length === 0 ? "" : ` · ${facts.join(" · ")}`}
		</>
	);
}
