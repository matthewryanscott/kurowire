// The last row in the field of an agent that sleeps (`still-field.tsx`), as Pi's own has it: what the agent runs on, which
// is changed there, where it works, and what it cost. The server knows all of that.

import { Meter } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { SessionLocation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { ComposerFooterView, type ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { memo, type ReactNode, useMemo, useState } from "react";
import type { Past } from "../glimpses.ts";
import { useStill } from "../kurowire.ts";
import { costWords, percent } from "../words.ts";
import styles from "./still.module.css";

const MODEL = ["model"] as const;
const NOTHING = [] as const;

export const StillFooter = memo(function StillFooterView({
	id,
	main,
	past: { cost, tokens },
}: {
	readonly id: SessionId;
	readonly main: ConversationKey;
	readonly past: Pick<Past, "cost" | "tokens">;
}) {
	const { acts, models } = useStill();
	/** What this agent may run on is asked for as one goes to choose. Until then the grid's list knows its model's name. */
	const [chooses, setChooses] = useState(false);
	const onChoose = () => setChooses(true);
	const offered = useSessionModels(chooses ? id : undefined, "own");
	const params = useMemo(() => ({ session: id, conversation: main }), [id, main]);
	const choice = useHeld(ConversationChoice, params, MODEL);
	const agent = useSessionAgent(id, NOTHING);
	const configure = agent.kind === "ready" ? agent.held.can.configure : undefined;
	const { overlap } = useAction();
	/** What was picked, until the server says so. */
	const [picked, setPicked] = useState<ModelChoice>();
	const onChange = async (next: ModelChoice) => {
		setPicked(next);
		const done = await overlap(
			(ctx) => configure?.setModel({ conversation: main, model: next }, ctx) ?? Promise.resolve(),
		);
		setPicked(undefined);
		if (done.kind === "failed") {
			acts.say(done.error);
		}
	};
	const rows = offered.kind === "ready" ? offered.rows : models;
	const model = picked ?? (choice.kind === "ready" ? choice.held.data.model : undefined) ?? null;
	const holds = rows
		?.find(({ provider }) => provider === model?.provider)
		?.models.find((each) => each.model === model?.model);
	const share = holds?.contextWindow ? Math.min(1, tokens / holds.contextWindow) : 0;
	const costs = costWords(cost) || "$0.00";
	return (
		<ComposerFooterView
			BuiltIn={Plain}
			figures={
				<div className={styles.figures}>
					<Figure title={`Context: ${percent(share)}% used`} what="context">
						<Meter.Root
							aria-hidden={true}
							className={styles.meter}
							render={<span />}
							semantic={semanticOf(share)}
							value={share * WHOLE}
						>
							<Meter.Track className={styles.track} render={<span />}>
								<Meter.Indicator
									className={share < NEARLY_FULL ? styles.plenty : undefined}
									render={<span />}
								/>
							</Meter.Track>
						</Meter.Root>
					</Figure>
					<Figure title={`Cost of this conversation: ${costs}`} what="cost">
						{costs}
					</Figure>
				</div>
			}
			location={<SessionLocation conversation={main} look="icon" session={id} />}
			pickers={
				// biome-ignore lint/a11y/noStaticElementInteractions: it only hears that one goes to what is in it.
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: as above.
				<span className={styles.pickers} onFocus={onChoose} onPointerEnter={onChoose}>
					<ModelPicker
						addProvidersAt={id}
						models={rows}
						{...(configure === undefined ? {} : { onChange: (next) => void onChange(next) })}
						value={model}
						variant="ghost"
					/>
				</span>
			}
		/>
	);
});

/** From here on Pi warns that a context is nearly full, and says that it is. */
const NEARLY_FULL = 0.8;
const FULL = 0.95;
const WHOLE = 100;
function semanticOf(share: number) {
	if (share < NEARLY_FULL) {
		return "neutral";
	}
	return share < FULL ? "warning" : "negative";
}

/** One figure. Its detail is in the agent's own conversation: a press goes on to it (`onward.ts`). */
const Figure = ({
	what,
	title,
	children,
}: {
	readonly what: "context" | "cost";
	readonly title: string;
	readonly children: ReactNode;
}) => (
	<button aria-label={title} className={styles.figure} data-kurowire-onward={what} title={title} type="button">
		{children}
	</button>
);

/** For a theme of Pi's that draws this row itself, and leaves something out. */
const Plain = ({ pickers, location, figures }: ComposerFooterViewProps) => (
	<>
		{pickers}
		{location}
		{figures}
	</>
);
