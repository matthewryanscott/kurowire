// Top left, in a sector with a branch of its own: how it stands, and its merging.

import { Button } from "@earendil-works/elanor-react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import type { GitState } from "../shapes.ts";
import { counted } from "../words.ts";
import styles from "./controls.module.css";

/** What of a branch is worth saying, in a few words each. */
const factsOf = ({ ahead, base, behind, dirty, merged }: GitState): readonly string[] => [
	...(merged === null ? [] : [`merged into ${base}`]),
	...(merged === null && ahead + dirty === 0 ? ["nothing to merge yet"] : []),
	...(ahead === 0 ? [] : [`${counted(ahead, "commit")} to merge`]),
	...(dirty === 0 ? [] : [`${counted(dirty, "file")} to commit first`]),
	...(behind === 0 || merged !== null ? [] : [`${behind} behind ${base}`]),
];

export function SectorBar() {
	const { data, sector: shown, git, acts, mayEdit } = useKurowire();
	const sector = data.sectors.find(({ id }) => id === shown);
	const state = git.get(shown);
	if (sector?.kind !== "worktree" || sector.state !== "ready") {
		return null;
	}
	const { branch, folder, problem } = sector;
	return (
		// Another sector's is another bar: a press begun on one never ends on the other.
		<div className={styles.sectorBar} data-kurowire-sector-bar="" data-kurowire-solid="" key={sector.id}>
			{/* First, so that it stays where it is, whatever is read meanwhile. */}
			{mayEdit && state !== undefined && state.ahead + state.dirty > 0 ? (
				<Button
					data-kurowire-merge=""
					hierarchy={state.ahead > 0 ? "primary" : "secondary"}
					iconStart={<Does.Merge />}
					onClick={() => acts.open({ kind: "merge", sector: sector.id })}
					title="Shows what would be merged, and where to. Nothing is merged until you say so there"
				>
					Merge…
				</Button>
			) : null}
			<code title={`This sector is a git worktree, on this branch, in ${folder}`}>{branch}</code>
			<span className={shared.muted}>git worktree</span>
			<span className={shared.muted}>{state === undefined ? null : factsOf(state).join(" · ")}</span>
			{state === undefined ? null : <Changes state={state} />}
			{problem === "" ? null : <span className={styles.conflict}>{problem}</span>}
		</div>
	);
}

/** How many lines changed, and whether they would conflict. */
function Changes({ state: { added, base, conflicts, removed } }: { readonly state: GitState }) {
	return (
		<>
			{added + removed === 0 ? null : (
				<span className={styles.lineCount}>
					<ins>+{added}</ins> <del>−{removed}</del>
				</span>
			)}
			{conflicts.length === 0 ? null : (
				<span className={styles.conflict} title={conflicts.join("\n")}>
					Conflicts with {base}
				</span>
			)}
		</>
	);
}
