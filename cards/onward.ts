// A press in the end of a conversation on what only Pi's own can do: open a file, show the steps. The agent's own
// conversation comes, and the press goes on to the same thing in it.

/** What is pressed, by what it is: in the still text it says so, and where it is in Pi's. */
const PIS = {
	file: "[data-file-chip='name']",
	steps: "[data-row-key^='act:'] button",
	made: ":is([data-transcript-call], [data-transcript-shown]) button",
	context: "[data-figure='context']",
	cost: "[data-figure='cost']",
} as const;
export type Onward = keyof typeof PIS;

const ONWARD = "[data-kurowire-onward]";
/** How long what was pressed is waited for in the conversation once that is there. */
const PATIENCE = 5000;

/** Whether all that is pressed in `still`, the end of a conversation, is in `there` by now: Pi has a file's name as plain words first. */
export const hasAll = (still: Element, there: Element): boolean =>
	(Object.entries(PIS) as [Onward, string][]).every(
		([kind, pis]) =>
			there.querySelectorAll(pis).length >= still.querySelectorAll(`[data-kurowire-onward="${kind}"]`).length,
	);

/**
 * Presses in a conversation what was pressed at `target` in `still`, its end, which looks pressed until then; without that
 * conversation it only stops to. `undefined`: that is nothing of the kind.
 */
export function onwardFrom(still: Element, target: Element): ((there: Element | undefined) => void) | undefined {
	const pressed = target.closest<HTMLElement>(ONWARD);
	if (pressed === null) {
		return undefined;
	}
	const kind = pressed.dataset.kurowireOnward as Onward;
	const says = pressed.textContent;
	const isAlike = (one: Element) => kind !== "file" || one.textContent === says;
	// Counted from the end: a conversation has more before what is kept of it.
	const after = [...still.querySelectorAll<HTMLElement>(ONWARD)]
		.filter((one) => one.dataset.kurowireOnward === kind && isAlike(one))
		.toReversed()
		.indexOf(pressed);
	pressed.ariaBusy = "true";
	return (there) => {
		pressed.ariaBusy = null;
		const until = performance.now() + PATIENCE;
		const press = () => {
			const found = [...(there?.querySelectorAll(PIS[kind]) ?? [])].filter(isAlike).at(-1 - after);
			if (found !== undefined) {
				found.closest<HTMLElement>("button, a")?.click();
			} else if (there?.isConnected === true && performance.now() < until) {
				// Where the page is busy it isn't there yet: a file's name is plain words at first.
				requestAnimationFrame(press);
			}
		};
		press();
	};
}
