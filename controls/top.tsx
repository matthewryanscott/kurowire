// Top right: who needs the person, everything stopped or held, the settings, the activity.

import { Button, IconButton, Popover } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { DockToRightIcon, SearchIcon, SettingsIcon } from "@earendil-works/pi-roam/v1/web";
import { Does } from "../action-icons.tsx";
import { StopEnds } from "../dialogs/ends.tsx";
import shared from "../kurowire.module.css";
import { type Doing, doing, useKurowire } from "../kurowire.ts";
import { useStatuses } from "../stores/statuses.ts";
import styles from "./controls.module.css";
import { Hint } from "./hint.tsx";

export function TopControls({
	activity,
	onActivity,
	onNext,
}: {
	readonly activity: boolean;
	readonly onActivity: () => void;
	readonly onNext: () => void;
}) {
	const kurowire = useKurowire();
	useStatuses(kurowire.statuses);
	const { data, acts, mayEdit } = kurowire;
	const tones = data.agents.map(({ id }) => ({ id, tone: doing(kurowire, id).tone }));
	const needs = tones.filter(({ tone }) => ASKS.has(tone)).length;
	const working = tones.filter(({ tone }) => tone === "working").map(({ id }) => id);
	return (
		<div className={styles.top} data-kurowire-solid="">
			{data.settings.frozen ? (
				<Button
					data-kurowire-unfreeze=""
					iconStart={<Does.Run />}
					hierarchy="primary"
					onClick={() => acts.freeze(false)}
				>
					Frozen · Unfreeze
				</Button>
			) : null}
			{needs > 0 ? (
				<Hint label="Next agent that needs you" of="nextWaiting">
					<Button data-kurowire-next="" hierarchy="secondary" onClick={onNext}>
						{needs} for you
					</Button>
				</Hint>
			) : null}
			{working.length > 0 && mayEdit ? <Running working={working} /> : null}
			<Hint label="Find an agent…" of="findAgent">
				<IconButton
					aria-label="Find an agent"
					data-kurowire-find=""
					density="default"
					onClick={() => acts.open({ kind: "find" })}
				>
					<SearchIcon />
				</IconButton>
			</Hint>
			<Hint label="Settings…">
				<IconButton
					aria-label="Settings"
					data-kurowire-settings=""
					density="default"
					onClick={() => acts.open({ kind: "settings" })}
				>
					<SettingsIcon />
				</IconButton>
			</Hint>
			<Hint label="Activity" of="activity">
				<IconButton
					aria-label="Activity"
					aria-pressed={activity}
					data-kurowire-activity=""
					density="default"
					onClick={onActivity}
				>
					<DockToRightIcon />
				</IconButton>
			</Hint>
		</div>
	);
}

/** How an agent does that has something for the person. */
const ASKS: ReadonlySet<Doing["tone"]> = new Set(["needs", "failed", "answered"]);

/** How many run, and the way to hold or to end all of it. */
function Running({ working }: { readonly working: readonly SessionId[] }) {
	const { acts, data } = useKurowire();
	return (
		<Popover.Root>
			<Popover.Trigger
				render={
					<Button
						data-kurowire-working=""
						hierarchy="tertiary"
						iconStart={<span className={shared.dot} data-tone="working" />}
					>
						{working.length} running
					</Button>
				}
			/>
			<Popover.Portal>
				<Popover.Positioner align="end">
					<Popover.Popup className={styles.stopCard} data-kurowire-look="">
						<p>
							<b>Freeze</b> lets agents finish, and holds what they send each other until you unfreeze the grid.
							Nothing is lost.
						</p>
						<p>
							The <b>kill switch</b> ends every run on the grid:
						</p>
						<StopEnds agents={data.agents.filter(({ id }) => working.includes(id))} />
						{data.settings.frozen ? null : (
							<p>Freeze first, and nobody is told or set to work again until you unfreeze.</p>
						)}
						<div className={shared.actions}>
							<Popover.Close render={<Button hierarchy="tertiary">Cancel</Button>} />
							{data.settings.frozen ? null : (
								<Popover.Close
									render={
										<Button
											hierarchy="secondary"
											iconStart={<Does.Freeze />}
											onClick={() => acts.freeze(true)}
										>
											Freeze
										</Button>
									}
								/>
							)}
							<Popover.Close
								render={
									<Button
										hierarchy="secondary"
										iconStart={<Does.Stop />}
										onClick={() =>
											void acts.run((edit, ctx) => edit.stop({ ids: [...working] }, ctx), "Every run ended")
										}
										semantic="negative"
									>
										Kill switch
									</Button>
								}
							/>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
