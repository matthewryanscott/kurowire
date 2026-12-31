// An agent's card on the map as wide as the screen: its head, its plan in one line, and the last words of its conversation as
// still text. Nothing in it scrolls or can be pressed: a tap anywhere steps inside.

import { memo, useMemo } from "react";
import { RowView } from "../cards/rows.tsx";
import { grownIn, useKept } from "../cards/still.tsx";
import { endOfRows, type Row } from "../ends/shape.ts";
import { Face } from "../glance/face.tsx";
import { GlanceFeed } from "../glance/feed.tsx";
import { stepOf, usePlan } from "../glance/plan.tsx";
import { useQuestion } from "../glance/question.ts";
import { QuestionIcon } from "../icons.tsx";
import { type Doing, useStill } from "../kurowire.ts";
import sizes from "../parts/from-afar.module.css";
import { StepsBar } from "../parts/steps-bar.tsx";
import { useAsking } from "../questions/here.tsx";
import type { Agent } from "../shapes.ts";
import { useStatus } from "../stores/statuses.ts";
import styles from "./map.module.css";

/** How many letters of what was said last there is room for: with a long answer all of it is a thousand elements. */
const FITS = 900;
const NO_ROWS: readonly Row[] = [];
/** Without its foot: what one can do with an answer is inside. */
const plainly = (row: Row): Row => (row.kind === "said" ? { ...row, final: false } : row);

export const AgentEnd = memo(function AgentEndView({ agent, does }: { readonly agent: Agent; readonly does: Doing }) {
	const { id } = agent;
	const { statuses } = useStill();
	const status = useStatus(statuses, id);
	const { runs, main = "" } = status;
	const all = useKept(id, status).kept?.rows ?? NO_ROWS;
	const rows = useMemo(() => endOfRows(all, FITS).rows.map(plainly), [all]);
	const grown = grownIn(rows);
	const where = useMemo(() => ({ session: id, conversation: main }), [id, main]);
	const plan = usePlan(agent);
	const asking = useAsking(id);
	return (
		<div className={`${sizes.sizes} ${styles.end}`}>
			<GlanceFeed id={id} />
			<header>
				<Face agent={agent} does={does} open={true} />
			</header>
			{plan === undefined ? null : (
				<div className={styles.plan} data-kurowire-plan={plan.look}>
					<span>{stepOf(plan)}</span>
					<StepsBar done={plan.done} of={plan.steps.length} />
					<small>
						{plan.done} of {plan.steps.length}
					</small>
				</div>
			)}
			<div className={styles.words} data-comes="">
				<div data-kurowire-scrolls="" inert={true}>
					{rows.map((row, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: only the end of them is shown, and nobody does anything in it.
						<RowView at={where} grows={runs && at === grown} key={at} row={row} />
					))}
				</div>
			</div>
			{asking?.waits === true ? <Asks agent={agent} does={does} /> : null}
		</div>
	);
});

/** What it asks, as its card says it from further away. */
const Asks = ({ agent, does }: { readonly agent: Agent; readonly does: Doing }) => (
	<p className={styles.asks}>
		<QuestionIcon />
		<span>{useQuestion(agent, does)}</span>
	</p>
);
