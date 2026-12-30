// What one writes in stays in sight as the keyboard takes its room. The phone brings a field up as it gets the caret, and by
// then the page is still as high as before.

const FIELD = "input, textarea, [contenteditable]";

/** As the `ref` of what scrolls: follows how high it is, and the field with the caret in it goes along. */
export function keepsInSight(scroller: HTMLElement | null): (() => void) | undefined {
	if (scroller === null) {
		return undefined;
	}
	// Told before the page is painted, so it isn't seen going.
	const sized = new ResizeObserver(() => {
		const field = document.activeElement;
		if (field?.matches(FIELD) === true && scroller.contains(field)) {
			field.scrollIntoView({ block: "nearest" });
		}
	});
	sized.observe(scroller);
	return () => sized.disconnect();
}
