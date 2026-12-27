// The defaults that come with Kurowire, roles or protocols, in a section that folds: below one's own, to be deleted at once
// and brought back.

import { useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { worded } from "../words.ts";
import { Ask } from "./ask.tsx";
import styles from "./defaults.module.css";
import { type Context, Refusal } from "./frame.tsx";

/** What a person who may change them does with all of them. */
export interface AllDefaults {
	readonly removeAll: (ctx: Context) => Promise<unknown>;
	readonly bringBack: (ctx: Context) => Promise<unknown>;
}

interface Given {
	readonly what: "roles" | "protocols";
	/** How many there are. */
	readonly count: number;
	/** Whether any is gone. */
	readonly away: boolean;
	/** Left out: this person may only look. */
	readonly all: AllDefaults | undefined;
	/** What becomes of who has one, as they are deleted. */
	readonly stays: string;
}

export function Defaults({
	isOpen,
	onToggle,
	children,
	...given
}: Given & { readonly isOpen: boolean; readonly onToggle: () => void; readonly children: ReactNode }) {
	const { what, count, away, all } = given;
	if (count === 0 && !away) {
		return null;
	}
	return (
		<fieldset aria-label="Defaults" className={styles.defaults} data-kurowire-defaults={what}>
			{count === 0 ? (
				<p>The defaults are deleted.</p>
			) : (
				<button aria-expanded={isOpen} className={styles.fold} onClick={onToggle} type="button">
					Defaults <small>{count}</small>
				</button>
			)}
			{count > 0 && isOpen ? (
				<>
					<p>Small examples to start from. Change them, or delete them.</p>
					{children}
				</>
			) : null}
			{all !== undefined && (count === 0 || isOpen) ? <Ways {...given} all={all} /> : null}
		</fieldset>
	);
}

/** All of them deleted, or brought back. */
function Ways({ what, count, away, all, stays }: Given & { readonly all: AllDefaults }) {
	const { pending, error, run } = useAction();
	const [isAsking, setAsking] = useState(false);
	const refused = error === undefined ? undefined : worded(error);
	const remove = async () => {
		const { kind } = await run((ctx) => all.removeAll(ctx));
		if (kind === "done") {
			setAsking(false);
		}
	};
	return (
		<div className={styles.ways}>
			{count === 0 ? null : (
				<button
					className={`${shared.textButton} ${shared.ends}`}
					data-kurowire-delete-defaults={what}
					onClick={() => setAsking(true)}
					type="button"
				>
					<Does.Delete /> Delete all defaults…
				</button>
			)}
			{away ? (
				<button
					className={shared.textButton}
					data-kurowire-bring-defaults={what}
					disabled={pending}
					onClick={() => void run((ctx) => all.bringBack(ctx))}
					type="button"
				>
					<Does.Restore /> Bring the defaults back
				</button>
			) : null}
			{isAsking ? (
				<Ask
					error={refused}
					name="delete-defaults"
					onClose={() => setAsking(false)}
					onYes={() => void remove()}
					over={count === 0 ? "They were deleted meanwhile." : undefined}
					pending={pending}
					title={`Delete all default ${what}?`}
					icon={<Does.Delete />}
					yes="Delete all defaults"
				>
					<ul>
						<li>No grid offers them any more, in any project. Those you changed go too.</li>
						<li>{stays}</li>
						<li>Your own {what} stay.</li>
						<li>Updates of Kurowire add none again, until you bring the defaults back.</li>
					</ul>
				</Ask>
			) : (
				<Refusal error={refused} />
			)}
		</div>
	);
}
