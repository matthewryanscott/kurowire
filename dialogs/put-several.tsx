// Several sessions that are there already, put on a grid at once: in one sector, each by its own name. What that changes is
// said of all of them together, and who can't come, and why, before anything is done.

import { BACKGROUND_CONTEXT, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import { useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Does } from "../action-icons.tsx";
import { takenOn } from "../board/names.ts";
import { editOf } from "../grid/bring.ts";
import shared from "../kurowire.module.css";
import { type Coming, useKurowire } from "../kurowire.ts";
import { asNew, type Start, startNew } from "../roles/drafts.ts";
import { useRoles } from "../roles/held.ts";
import { RoleMenu } from "../roles/menu.tsx";
import { RolesWindow } from "../roles/window.tsx";
import type { Role } from "../shapes.ts";
import { counted, firstOf, problemOf, worded } from "../words.ts";
import { Known, type Learnt, TogetherChange } from "./changes-together.tsx";
import styles from "./dialogs.module.css";
import { Actions, Form, Frame, Submit } from "./frame.tsx";
import { useHaving } from "./having.ts";
import { nameFor, type Onto, sectorProblem, useGrid, useSector } from "./put-on.tsx";
import { WhichSector } from "./which-grid.tsx";

/** One that was picked. */
export interface Picked {
	readonly session: SessionId;
	readonly name: string;
}

export function PutSeveral({
	picked,
	onto,
	onClose,
}: {
	readonly picked: readonly Picked[];
	readonly onto: Onto;
	readonly onClose: () => void;
}) {
	return (
		<Frame name="put-several" onClose={onClose} title={`Put ${counted(picked.length, "session")} on the grid`}>
			<Several onClose={onClose} onto={onto} picked={picked} />
		</Frame>
	);
}

function Several({ picked, onto: { which, sector: first, at }, onClose }: Parameters<typeof PutSeveral>[0]) {
	const { acts } = useKurowire();
	const grid = useGrid(which);
	const { into, sector, setSector } = useSector(which, grid.sectors, first);
	const [role, setRole] = useState<Role>();
	const [learnt, setLearnt] = useState<ReadonlyMap<SessionId, Learnt>>(new Map());
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	const problem = sectorProblem(grid, sector);
	const refused = useRefused(picked, which.thing, which.workspace, problem === undefined ? into : undefined);
	const all = picked.map((one) => {
		const facts = learnt.get(one.session);
		return { ...one, facts, why: facts?.why ?? refused?.get(one.session) };
	});
	const stay = all.filter(({ why }) => why !== undefined);
	const come = all.filter(({ why }) => why === undefined);
	const names = namesFor(come, takenOn(grid));
	const isKnown = refused !== undefined && all.every(({ facts }) => facts !== undefined);
	const moving = come.filter(({ facts }) => facts?.move !== undefined).length;
	const put = async () => {
		setPending(true);
		setError(undefined);
		const coming = come.map(
			({ session, facts }, n): Coming => ({ session, name: names[n] ?? "", from: facts?.move?.parent }),
		);
		const why = await acts.putSessions(coming, { sector: into, at, role });
		setPending(false);
		if (why === undefined) {
			onClose();
		} else {
			setError(why);
		}
	};
	const ready = isKnown && problem === undefined && come.length > 0;
	return (
		<Form onSend={() => void put()} ready={ready && !pending}>
			{picked.map(({ session }) => (
				<Known
					key={session}
					onKnow={(facts) => setLearnt((before) => new Map([...before, [session, facts]]))}
					sector={sector}
					session={session}
					which={which}
				/>
			))}
			<WhichSector onPick={setSector} picked={into} sectors={grid.sectors} />
			{come.length === 0 ? null : <Names come={come} names={names} />}
			{stay.length === 0 ? null : (
				<section aria-label="Who can't come" className={styles.block} data-kurowire-cant-come="">
					<div className={styles.explained}>
						<b>
							{stay.length === all.length
								? "None of them can come"
								: `${counted(stay.length, "session")} can't come`}
						</b>
						<ul>
							{stay.map(({ session, name, why }) => (
								<li key={session}>
									{name}: {why}
								</li>
							))}
						</ul>
					</div>
				</section>
			)}
			{isKnown && problem === undefined ? (
				<TogetherChange all={come.flatMap(({ facts }) => (facts === undefined ? [] : [facts]))} />
			) : null}
			{isKnown || problem !== undefined ? null : <p className={shared.muted}>Looking what changes for them…</p>}
			<RoleForAll onPick={setRole} role={role} workspace={which.workspace} />
			<Actions error={error ?? problem} holds={true} onClose={onClose}>
				<Submit disabled={!ready} icon={<Does.PutOnGrid />} pending={pending}>
					{moving === 0 ? `Put ${come.length} on grid` : `Move ${moving} and put ${come.length} on grid`}
				</Submit>
			</Actions>
		</Form>
	);
}

/** What each is called on the grid: its title, or as near to that as is free. */
function namesFor(come: readonly Picked[], taken: readonly string[]): string[] {
	const names: string[] = [];
	for (const { name } of come) {
		names.push(nameFor(name, [...taken, ...names]));
	}
	return names;
}

/** Who comes, and which of them have another name there. */
function Names({ come, names }: { readonly come: readonly Picked[]; readonly names: readonly string[] }) {
	const others = come.flatMap(({ name }, n) => (names[n] === name ? [] : [`“${names[n]}”`]));
	return (
		<p>
			{firstOf(come.map(({ name }) => name))}.
			{others.length === 0 ? null : (
				<span className={shared.muted}>
					{" "}
					Called otherwise on the grid: {firstOf(others)}.{" "}
					{others.length === 1 ? "Its session keeps" : "The sessions keep"}{" "}
					{others.length === 1 ? "its title" : "their titles"}.
				</span>
			)}
		</p>
	);
}

/** Why each of `picked` can't be put in `sector`, as the server says before anything moves; `undefined`: it didn't yet. */
function useRefused(
	picked: readonly Picked[],
	grid: ThingId | undefined,
	workspace: Onto["which"]["workspace"],
	sector: string | undefined,
): ReadonlyMap<SessionId, string> | undefined {
	const host = useHost();
	const [told, setTold] = useState<{ readonly of: string; readonly why: ReadonlyMap<SessionId, string> }>();
	useEffect(() => {
		if (grid === undefined || sector === undefined) {
			return;
		}
		let isOver = false;
		const ask = async ({ session }: Picked): Promise<readonly (readonly [SessionId, string])[]> => {
			try {
				await host.root(async (ctx) => {
					const edit = await editOf({ workspace, grid }, ctx);
					await edit.checkAdopt({ session, sector }, ctx);
				}, BACKGROUND_CONTEXT);
				return [];
			} catch (error) {
				return [[session, worded(problemOf(error))]];
			}
		};
		void Promise.all(picked.map(ask)).then((all) => {
			if (!isOver) {
				setTold({ of: sector, why: new Map(all.flat()) });
			}
		});
		return () => {
			isOver = true;
		};
	}, [host, picked, grid, workspace, sector]);
	return told?.of === sector ? told?.why : undefined;
}

/** No role, unless the person has one for all of them. */
function RoleForAll({
	role,
	workspace,
	onPick,
}: {
	readonly role: Role | undefined;
	readonly workspace: Onto["which"]["workspace"];
	readonly onPick: (role: Role | undefined) => void;
}) {
	const roles = useRoles(workspace);
	const having = useHaving();
	const [opened, setOpened] = useState<Start>();
	return (
		<section className={styles.pick}>
			<b>Role</b>
			<div className={styles.inline}>
				<RoleMenu
					button={
						<button className={styles.chip} data-kurowire-role-for-all="" type="button">
							{role?.name ?? "None"} ▾
						</button>
					}
					inCell={true}
					onOpen={(name) => setOpened(name === undefined ? { id: undefined } : startNew(asNew({ name }, roles)))}
					onPick={onPick}
					roles={roles}
				/>
				{role === undefined ? null : (
					<button
						className={shared.textButton}
						data-kurowire-no-role=""
						onClick={() => onPick(undefined)}
						type="button"
					>
						No role
					</button>
				)}
				<span className={shared.muted}>
					{role === undefined ? "You can give each one its own later." : "All of them get it."} None is an
					operator.
				</span>
			</div>
			{opened === undefined ? null : (
				<RolesWindow having={having} onClose={() => setOpened(undefined)} roles={roles} start={opened} />
			)}
		</section>
	);
}
