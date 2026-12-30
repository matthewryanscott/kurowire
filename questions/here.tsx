// A question on a card that shows no conversation, collapsed or from afar: that there is one, and the form beside the card
// at one press, with the keys on the first question.

import { Popover } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ReactNode, SyntheticEvent } from "react";
import { useStill } from "../kurowire.ts";
import { useNow } from "../stores/now.ts";
import { plainWords } from "../words.ts";
import { Matters } from "./dock.tsx";
import { useAsked } from "./held.ts";
import styles from "./questions.module.css";

interface Asking {
	/** What it does, and what about, in a line. */
	readonly words: string;
	readonly about: string;
	/** Whether it can't go on without. */
	readonly waits: boolean;
}
/** What agent `id` asks; `undefined`: nothing. */
export function useAsking(id: SessionId): Asking | undefined {
	const { now } = useStill();
	const own = (value: typeof now.value) => value.data.questions.filter(({ session }) => session === id);
	const words = useNow(now, (value) => {
		const all = own(value);
		const first = all.find((one) => one.waits) ?? all.find((one) => !one.closed) ?? all[0];
		return first === undefined ? "" : `${first.closed ? "Took back" : "Asks you"}: ${plainWords(first.about)}`;
	});
	const waits = useNow(now, (value) => own(value).some((one) => one.waits));
	return words === "" ? undefined : { words, about: words.slice(words.indexOf(": ") + 2), waits };
}

const NOBODY: readonly string[] = [];

const Held = ({ id }: { readonly id: SessionId }) => (
	<Matters asked={useAsked(id)} session={id} others={NOBODY} takesKeys={true} />
);

/** Under the form is the card, which is dragged and opened by its presses. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

export const AnswerHere = ({
	id,
	className,
	children,
}: {
	readonly id: SessionId;
	readonly className: string | undefined;
	readonly children: ReactNode;
}) => (
	<Popover.Root>
		<Popover.Trigger className={className} data-kurowire-answer="" onDoubleClick={keep} onPointerDown={keep}>
			{children}
		</Popover.Trigger>
		<Popover.Portal>
			<Popover.Positioner align="center" collisionPadding={16} side="right" sideOffset={28}>
				<Popover.Popup
					className={styles.here}
					data-kurowire-here=""
					data-kurowire-look=""
					// The form takes them once it is there.
					initialFocus={false}
					onDoubleClick={keep}
					onPointerDown={keep}
				>
					<section aria-label="Questions for you" className={styles.dock}>
						<Held id={id} />
					</section>
				</Popover.Popup>
			</Popover.Positioner>
		</Popover.Portal>
	</Popover.Root>
);
