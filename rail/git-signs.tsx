// How a sector's branch stands, in signs: each says what it is in a sentence, where it is pointed at and to who can't see it.

import { ArrowDownwardIcon, ArrowUpwardIcon, EditIcon } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";
import { Hint } from "../controls/hint.tsx";
import type { GitState, Sector } from "../shapes.ts";
import { counted } from "../words.ts";
import styles from "./rail.module.css";

interface Fact {
	readonly of: "branch" | "ahead" | "behind" | "dirty";
	/** All drawn alike, not letters: in each font an arrow has another size and place. */
	readonly Icon?: ComponentType;
	readonly shows: string;
	readonly says: string;
	readonly isBad?: boolean;
}

/** What there is to say of a branch; nothing of one that has nothing to merge. */
export function factsOf(kind: Sector["kind"], state: GitState | undefined): readonly Fact[] {
	if (state === undefined || !state.repo) {
		return [];
	}
	const { ahead, base, behind, branch, conflicts, dirty, merged } = state;
	const changed: readonly Fact[] =
		dirty === 0
			? []
			: [
					{
						of: "dirty",
						Icon: EditIcon,
						shows: `${dirty}`,
						says: `${counted(dirty, "changed file")} not committed yet`,
					},
				];
	if (kind !== "worktree") {
		return kind === "core" && branch !== ""
			? [...changed, { of: "branch", shows: branch, says: `The project is on the branch ${branch}` }]
			: changed;
	}
	if (merged !== null || ahead + dirty === 0) {
		return [];
	}
	const clash = conflicts.length === 0 ? "" : `. They would conflict in ${conflicts.join(", ")}`;
	return [
		...(ahead === 0
			? []
			: [
					{
						of: "ahead",
						Icon: ArrowUpwardIcon,
						shows: `${ahead}`,
						says: `${counted(ahead, "commit")} to merge into ${base}${clash}`,
						isBad: conflicts.length > 0,
					} as const,
				]),
		...(behind === 0
			? []
			: [
					{
						of: "behind",
						Icon: ArrowDownwardIcon,
						shows: `${behind}`,
						says: `${base} has ${counted(behind, "commit")} that ${behind === 1 ? "isn't" : "aren't"} here`,
					} as const,
				]),
		...changed,
	];
}

export const GitSigns = ({ facts }: { readonly facts: readonly Fact[] }) =>
	facts.length === 0 ? null : (
		<span className={styles.git}>
			{facts.map(({ of, Icon, shows, says, isBad = false }) => (
				<Hint key={of} label={says} side="right">
					<span
						aria-label={says}
						className={styles.fact}
						data-bad={isBad ? "" : undefined}
						data-kurowire-git={of}
						role="img"
					>
						{Icon === undefined ? null : <Icon />}
						{shows}
					</span>
				</Hint>
			))}
		</span>
	);
