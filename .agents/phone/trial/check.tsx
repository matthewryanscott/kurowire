// One minute on a phone (`?check`): does the box stand free over its keyboard? What lies over a page there, a line of the
// browser's own, no page can find out. So this asks the person who sees it, and moves the box until he says yes. What came of
// it is noted, and kept on the device: from then on the trial keeps as much air.

import { Button } from "@earendil-works/elanor-react";
import { useEffect, useState } from "react";
import { asked } from "./asked.ts";
import { note } from "./measure.ts";
import styles from "./phone.module.css";
import { room, useKeyboard } from "./room.ts";

export const isCheck = asked.has("check");
/** By how much the box goes up with each "Not yet", in pixels. */
const MORE = 6;

export function Check({ onBegin }: { readonly onBegin: () => void }) {
	const [step, setStep] = useState<"tap" | "free" | "line" | "over">("tap");
	const [more, setMore] = useState(0);
	const [isGone, setGone] = useState(false);
	const isUp = useKeyboard() > 0;
	// biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens.
	useEffect(() => {
		room.airMore(0);
		const wait = setTimeout(onBegin, 700);
		return () => clearTimeout(wait);
	}, []);
	useEffect(() => {
		// Once it stands, not on its way.
		const wait = isUp && step === "tap" ? setTimeout(() => setStep("free"), 700) : undefined;
		return () => clearTimeout(wait);
	}, [isUp, step]);
	if (isGone) {
		return null;
	}
	const say = (answer: string, next: typeof step) => {
		note("check", { asked: step, answer, more, line: room.line, inner: innerHeight, keyboard: room.keyboard });
		setStep(next);
	};
	return (
		<section
			aria-label="One question"
			className={styles.check}
			// The keyboard stays while one answers.
			onMouseDown={(event) => event.preventDefault()}
		>
			{step === "tap" ? <p>Tap the box below, so that the keyboard comes.</p> : null}
			{step === "free" ? (
				<>
					<p>{more === 0 ? "Do you see all of the box, with a little air under it?" : "And now?"}</p>
					<div>
						<Button
							hierarchy="secondary"
							onClick={() => {
								say("not yet", "free");
								setMore(more + MORE);
								room.airMore(more + MORE);
							}}
						>
							Not yet
						</Button>
						<Button hierarchy="primary" onClick={() => say("yes", "line")}>
							Yes
						</Button>
					</div>
				</>
			) : null}
			{step === "line" ? (
				<>
					<p>Is there a thin line with an address right above the keyboard?</p>
					<div>
						<Button hierarchy="secondary" onClick={() => say("no", "over")}>
							No
						</Button>
						<Button hierarchy="secondary" onClick={() => say("yes", "over")}>
							Yes
						</Button>
					</div>
				</>
			) : null}
			{step === "over" ? (
				<>
					<p>Thank you, that was all. Go on and try the rest.</p>
					<div>
						<Button hierarchy="primary" onClick={() => setGone(true)}>
							Close
						</Button>
					</div>
				</>
			) : null}
		</section>
	);
}
