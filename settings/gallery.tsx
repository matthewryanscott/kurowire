// The protocols there are, drawn, one's own before the defaults: in the settings, where a press puts one on the grid, and on
// the library's page.

import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { changeOf } from "../defaults.ts";
import { Ask } from "../dialogs/ask.tsx";
import { Defaults } from "../dialogs/defaults.tsx";
import { DeleteSaved } from "../dialogs/delete.tsx";
import { Actions, type Context, Frame, Submit } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { isBuiltIn, ownFirst } from "../library.ts";
import { Sign } from "../parts/sign.tsx";
import { usePhone } from "../phone/form.ts";
import styles from "../protocols.module.css";
import type { Protocol } from "../shapes.ts";
import { Row, Rows } from "../sheets/row.tsx";
import { Sketch } from "../sketch.tsx";
import { worded } from "../words.ts";
import rows from "./plan-rows.module.css";
import { RenameProtocol } from "./rename.tsx";

/** What the library lets who may change it do. */
interface LibraryEdit {
	readonly putProtocol: (plan: Protocol, ctx: Context) => Promise<unknown>;
	readonly removeProtocol: (which: { readonly id: string }, ctx: Context) => Promise<unknown>;
	readonly removeDefaults: (none: Record<never, never>, ctx: Context) => Promise<unknown>;
	readonly bringDefaults: (none: Record<never, never>, ctx: Context) => Promise<unknown>;
}
/** The library as a page has it. */
export interface LibraryHeld {
	readonly protocols: readonly Protocol[];
	/** Whether a default was deleted. */
	readonly away: boolean;
	/** Left out: this person may only look. */
	readonly edit: LibraryEdit | undefined;
}

/** What is asked or written about one of them. */
interface Doing {
	readonly plan: Protocol;
	readonly what: "delete" | "rename" | "reset";
}

interface Given {
	readonly library: LibraryHeld;
	/** Puts one on the grid; left out: there is none, or this person may not. */
	readonly onPress?: ((plan: Protocol) => void) | undefined;
	readonly pending?: boolean;
	/** The id of the one that is being put on. */
	readonly applying?: string | undefined;
}

export function Gallery({ library, ...plans }: Given) {
	const { protocols, away, edit } = library;
	const [unfolded, setUnfolded] = useState<boolean>();
	const [doing, setDoing] = useState<Doing>();
	const own = ownFirst(protocols).filter(({ id }) => !isBuiltIn(id));
	const ours = protocols.filter(({ id }) => isBuiltIn(id));
	const isOpen = unfolded ?? own.length === 0;
	const onDo = edit === undefined ? undefined : setDoing;
	const isPhone = usePhone();
	return (
		<>
			{own.length === 0 && !isPhone ? (
				<p className={shared.muted} data-kurowire-no-own="protocols">
					No protocol of your own yet. Arrange a crew on a grid, and save it.
				</p>
			) : null}
			{own.length === 0 ? null : <Plans {...plans} onDo={onDo} plans={own} />}
			<Defaults
				all={
					edit && {
						removeAll: (ctx) => edit.removeDefaults({}, ctx),
						bringBack: (ctx) => edit.bringDefaults({}, ctx),
					}
				}
				away={away}
				count={ours.length}
				isOpen={isOpen}
				onToggle={() => setUnfolded(!isOpen)}
				stays="Agents, cells and notes that came from one stay where they are."
				what="protocols"
			>
				<Plans {...plans} onDo={onDo} plans={ours} />
			</Defaults>
			{doing === undefined || edit === undefined ? null : (
				<Do {...doing} edit={edit} key={doing.plan.id} onClose={() => setDoing(undefined)} protocols={protocols} />
			)}
		</>
	);
}

function Do({
	plan,
	what,
	edit,
	protocols,
	onClose,
}: Doing & {
	readonly edit: LibraryEdit;
	readonly protocols: readonly Protocol[];
	readonly onClose: () => void;
}) {
	const { pending, error, run } = useAction();
	const does = async (change: (ctx: Context) => Promise<unknown>) => {
		const { kind } = await run(change);
		if (kind === "done") {
			onClose();
		}
	};
	if (what === "rename") {
		return (
			<RenameProtocol
				onClose={onClose}
				onSave={(next, ctx) => edit.putProtocol(next, ctx)}
				plan={plan}
				protocols={protocols}
			/>
		);
	}
	const isThere = protocols.some(({ id }) => id === plan.id);
	const asks = { error: error === undefined ? undefined : worded(error), onClose, pending };
	const original = changeOf("protocol", plan)?.original;
	return what === "reset" && original !== undefined ? (
		<Ask
			{...asks}
			name="reset-protocol"
			onYes={() => void does((ctx) => edit.putProtocol(original, ctx))}
			over={isThere ? undefined : "It was deleted meanwhile."}
			title={`Set “${plan.name}” back?`}
			icon={<Does.SetBack />}
			yes="Set it back"
		>
			<p>
				It is Kurowire's “{original.name}” again, with its agents, cells and notes. What you changed in it is lost.
			</p>
		</Ask>
	) : (
		<DeleteSaved
			{...asks}
			isDefault={isBuiltIn(plan.id)}
			isThere={isThere}
			name={plan.name}
			onYes={() => void does((ctx) => edit.removeProtocol({ id: plan.id }, ctx))}
		/>
	);
}

function Plans({
	plans,
	onPress,
	onDo,
	pending = false,
	applying,
}: Omit<Given, "library"> & {
	readonly plans: readonly Protocol[];
	readonly onDo: ((doing: Doing) => void) | undefined;
}) {
	const isPhone = usePhone();
	if (isPhone) {
		return <PlanRows applying={applying} onDo={onDo} onPress={onPress} pending={pending} plans={plans} />;
	}
	return (
		<div className={styles.gallery}>
			{plans.map((plan) => {
				const drawn = (
					<>
						<Sketch plan={plan} />
						<strong>{applying === plan.id ? "Setting up…" : plan.name}</strong>
						<span>{plan.description}</span>
					</>
				);
				return (
					<article className={styles.plan} key={plan.id}>
						{onPress === undefined ? (
							<div className={styles.planPress} data-kurowire-protocol={plan.name}>
								{drawn}
							</div>
						) : (
							<button
								aria-label={`Put ${plan.name} on the grid`}
								className={styles.planPress}
								data-kurowire-protocol={plan.name}
								disabled={pending}
								onClick={() => onPress(plan)}
								type="button"
							>
								{drawn}
							</button>
						)}
						{onDo === undefined ? null : (
							<div className={styles.ways}>
								{waysOf(plan).map(([what, words, Icon]) => (
									<Sign
										data-kurowire-protocol-way={what}
										ends={what === "delete"}
										Icon={Icon}
										key={what}
										label={words}
										of={plan.name}
										onClick={() => onDo({ plan, what })}
									/>
								))}
							</div>
						)}
					</article>
				);
			})}
		</div>
	);
}

/** What one can do with one, beside putting it on. */
const waysOf = ({ id, ...plan }: Protocol) =>
	[
		["rename", "Rename…", Does.Edit],
		...(isBuiltIn(id) && changeOf("protocol", { id, ...plan }) !== undefined
			? ([["reset", "Set back…", Does.SetBack]] as const)
			: []),
		["delete", "Delete…", Does.Delete],
	] as const;

/** On a phone a row each, with its shape where others have an icon. A press opens what one can do with it. */
function PlanRows({ plans, onPress, onDo, pending = false, applying }: Parameters<typeof Plans>[0]) {
	const [picked, setPicked] = useState<string>();
	const open = plans.find(({ id }) => id === picked);
	const close = () => setPicked(undefined);
	const does = (then: () => void) => () => {
		close();
		then();
	};
	return (
		<div className={rows.plans}>
			{plans.map((plan) => (
				<button
					className={rows.press}
					data-kurowire-protocol={plan.name}
					disabled={pending}
					key={plan.id}
					onClick={() => setPicked(plan.id)}
					type="button"
				>
					<Sketch plan={plan} />
					<strong>{applying === plan.id ? "Setting up…" : plan.name}</strong>
					<span>{plan.description}</span>
				</button>
			))}
			{open === undefined ? null : (
				<Frame low={true} name="protocol" onClose={close} title={open.name}>
					<p className={shared.muted}>{open.description}</p>
					<div className={rows.shape}>
						<Sketch plan={open} />
					</div>
					{onDo === undefined ? null : (
						<Rows>
							{waysOf(open).map(([what, words, Icon]) => (
								<Row
									ends={what === "delete"}
									handle={{ "data-kurowire-protocol-way": what }}
									icon={<Icon />}
									key={what}
									name={words}
									onPress={does(() => onDo({ plan: open, what }))}
								/>
							))}
						</Rows>
					)}
					<Actions onClose={close}>
						{onPress === undefined ? null : (
							<Submit onClick={does(() => onPress(open))}>Put it in this sector</Submit>
						)}
					</Actions>
				</Frame>
			)}
		</div>
	);
}
