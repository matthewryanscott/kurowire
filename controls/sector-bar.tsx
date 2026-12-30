// Top left, in a sector with a branch of its own: how it stands, and its merging.

import { Button } from "@earendil-works/elanor-react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { factsOf, GitSigns } from "../rail/git-signs.tsx";
import type { GitState } from "../shapes.ts";
import styles from "./controls.module.css";
import { Hint } from "./hint.tsx";

/** How its branch stands: in the signs its row has at the left, or in words where there is nothing to merge. */
function Standing({ state }: { readonly state: GitState }) {
	const facts = factsOf("worktree", state);
	if (facts.length > 0) {
		return <GitSigns facts={facts} />;
	}
	return state.merged === null ? "Nothing to merge yet" : `Merged into ${state.base}`;
}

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
			<div className={styles.lasting}>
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
				<Hint label={`This sector is a git worktree, on the branch ${branch}, in ${folder}`}>
					<code>{branch}</code>
				</Hint>
			</div>
			{/* From here on in the order in which it is worth its room: the last gives way first. */}
			{problem === "" ? null : (
				<span className={styles.problem} title={problem}>
					{problem}
				</span>
			)}
			{state === undefined ? null : (
				<span className={shared.muted} data-kurowire-standing="">
					<Standing state={state} />
				</span>
			)}
			<span className={shared.muted} data-kurowire-worktree="">
				git worktree
			</span>
			{state === undefined || state.added + state.removed === 0 ? null : (
				<span className={styles.lineCount} data-kurowire-lines="">
					<ins>+{state.added}</ins>
					<del>−{state.removed}</del>
				</span>
			)}
		</div>
	);
}
