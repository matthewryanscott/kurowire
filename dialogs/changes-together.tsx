// What several sessions' coming to a grid changes, said once for all of them: who moves, who gets access by that, and who
// works in another folder. What is known of each comes from the same place as for one alone (`what-changes.tsx`).

import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useEffect } from "react";
import type { Sector } from "../shapes.ts";
import { firstOf, listed } from "../words.ts";
import styles from "./dialogs.module.css";
import { useSession } from "./put-on.tsx";
import { type Gains, NO_MOVE, useGains, useMove, useNewFolder, useWritesToOthers } from "./what-changes.tsx";
import type { Which } from "./which-grid.tsx";

/** What was found out about one of them. */
export interface Learnt {
	readonly name: string;
	/** Why it can't come; `undefined`: nothing the page knows of. */
	readonly why?: string | undefined;
	readonly isWorking: boolean;
	readonly move?:
		| {
				readonly parent: WorkspaceId;
				readonly from: string;
				readonly to: string;
				readonly gains: Gains;
				/** Who has no access any more, and what it doesn't reach then. */
				readonly loses: readonly string[];
				readonly stays: readonly string[];
				/** What of either the person may not see, and what else the move takes. */
				readonly more: number;
		  }
		| undefined;
	/** The folder it will work in, where that is another. */
	readonly folder?: string | undefined;
	readonly writes: boolean;
}

/** Finds out about one, and draws nothing: each needs hooks of its own. */
export function Known({
	session,
	which,
	sector,
	onKnow,
}: {
	readonly session: SessionId;
	readonly which: Which;
	readonly sector: Pick<Sector, "workdir"> | undefined;
	readonly onKnow: (learnt: Learnt) => void;
}) {
	const known = useSession(session);
	const move = useMove(session, known?.above ?? [], which);
	const gains = useGains(session, which.workspace, known?.isPrivate === true);
	const folder = useNewFolder(session, which.workspace, sector);
	const writes = useWritesToOthers(session);
	const { hold } = move ?? {};
	const learn = (): Learnt | undefined => {
		if (known === undefined || folder === "loading" || hold?.kind === "loading") {
			return undefined;
		}
		const { name, isWorking } = known;
		if (!known.mayChange) {
			return { name, isWorking, writes, why: "You can look at it, not change it: that takes Editor in it" };
		}
		const works = { name, isWorking, writes, ...(folder === undefined ? {} : { folder: folder.to.folder }) };
		if (move === undefined || hold === undefined) {
			return works;
		}
		if (hold.kind !== "ready") {
			return { ...works, why: hold.kind === "failed" ? hold.error : NO_MOVE };
		}
		const { things, unseenThings, parties, unseenParties, groupUses, choices } = hold.held.data.report;
		return {
			...works,
			move: {
				...{ parent: move.parent, from: move.from, to: move.to, gains },
				loses: parties.map((party) => party.name || "an agent"),
				stays: things.map((thing) => thing.name),
				more: unseenThings + unseenParties + groupUses.roles + groupUses.invites + choices.length,
			},
		};
	};
	const said = JSON.stringify(learn());
	// biome-ignore lint/correctness/useExhaustiveDependencies: told again once it says something else, not at each drawing.
	useEffect(() => {
		if (said !== undefined) {
			onKnow(JSON.parse(said) as Learnt);
		}
	}, [said]);
	return null;
}

const once = (names: readonly string[]): string[] => [...new Set(names)];

/** What changes for `all`; nothing is shown where nothing does. */
export function TogetherChange({ all }: { readonly all: readonly Learnt[] }) {
	const moving = all.flatMap(({ name, move }) => (move === undefined ? [] : [{ name, ...move }]));
	const folders = [...Map.groupBy(all, ({ folder }) => folder)].flatMap(([folder, those]) =>
		folder === undefined ? [] : [{ folder, those }],
	);
	if (moving.length + folders.length === 0 && !all.some(({ writes }) => writes)) {
		return null;
	}
	/** Which of all it is: said by name where it isn't every one. */
	const who = (those: readonly { readonly name: string }[]) =>
		those.length === all.length ? "All of them" : firstOf(those.map(({ name }) => name));
	return (
		<section aria-label="What changes" className={styles.block} data-kurowire-changes="">
			{moving.length === 0 ? null : <Moving moving={moving} who={who} />}
			{folders.map(({ folder, those }) => (
				<div className={styles.explained} data-kurowire-works-in="" key={folder}>
					<b>
						{who(those)} {those.length === 1 && all.length > 1 ? "works" : "work"} in another folder from the next
						step
					</b>
					<p>
						<code className={styles.path}>{folder}</code>
					</p>
					<p>
						{those.some(({ isWorking }) => isWorking)
							? `At work now: ${firstOf(those.filter(({ isWorking }) => isWorking).map(({ name }) => name))}. The step under way is finished where it is. `
							: ""}
						What was changed stays where it is, and off the grid each works there again.
					</p>
				</div>
			))}
			{all.some(({ writes }) => writes) ? (
				<p className={styles.explained} data-kurowire-reach="">
					While on the grid they write to agents there they have an uplink to, and to no other session.
				</p>
			) : null}
		</section>
	);
}

type Move = NonNullable<Learnt["move"]> & { readonly name: string };

function Moving({
	moving,
	who,
}: {
	readonly moving: readonly Move[];
	readonly who: (those: readonly Move[]) => string;
}) {
	const to = moving[0]?.to ?? "";
	const loses = once(moving.flatMap((move) => move.loses));
	const stays = once(moving.flatMap((move) => move.stays));
	const lines = [
		...gainWords(moving, to),
		loses.length === 0 ? "" : `Lose access: ${firstOf(loses)}.`,
		stays.length === 0 ? "" : `Stay behind, out of their reach: ${firstOf(stays)}.`,
		moving.some(({ more }) => more > 0)
			? "More than that changes by the move, such as choices to make again. Put one on alone to see all of it."
			: "",
	].filter((line) => line !== "");
	return (
		<div className={styles.explained} data-kurowire-moves="">
			<b>
				{who(moving)} {moving.length === 1 ? "moves" : "move"} from {listed(once(moving.map(({ from }) => from)))}{" "}
				to {to}
			</b>
			<ul>
				{lines.map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
		</div>
	);
}

/** Who gets access to them: the same is said once. */
function gainWords(moving: readonly Move[], to: string): string[] {
	const by = Map.groupBy(moving, ({ gains }) => gains.kind);
	const hidden = by.get("private") ?? [];
	const open = by.get("all") ?? [];
	const named = once(moving.flatMap(({ gains }) => (gains.kind === "named" ? gains.names : [])));
	return [
		open.length > 0 ? `Everyone who has access to ${to} gets access to them.` : "",
		open.length === 0 && named.length > 0
			? `${listed(named)} ${named.length === 1 ? "gets" : "get"} access to them.`
			: "",
		open.length + named.length === 0 && hidden.length < moving.length ? "Nobody gets access who has none now." : "",
		hidden.length > 0
			? `${firstOf(hidden.map(({ name }) => name))} ${hidden.length === 1 ? "stays" : "stay"} private.`
			: "",
	].filter((line) => line !== "");
}
