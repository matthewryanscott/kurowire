// A name written anew in its place: Enter or a press elsewhere keeps it, and so does going far away (`grid/stage.ts`), where
// there is no field for it. Escape doesn't.

import { NAME_MAX } from "../shapes.ts";
import { isOfWord } from "./composing.ts";

export function Rename({
	name,
	className,
	onRename,
	onClose,
}: {
	readonly name: string;
	readonly className: string | undefined;
	/** Told of another name. */
	readonly onRename: (name: string) => void;
	readonly onClose: () => void;
}) {
	return (
		<input
			// biome-ignore lint/a11y/noAutofocus: the person asked to rename it.
			autoFocus={true}
			className={className}
			data-kurowire-rename=""
			defaultValue={name}
			maxLength={NAME_MAX}
			onBlur={(event) => {
				onClose();
				const next = event.target.value.trim();
				if (next !== "" && next !== name) {
					onRename(next);
				}
			}}
			onKeyDown={(event) => {
				event.stopPropagation();
				if (isOfWord(event)) {
					return;
				}
				if (event.key === "Enter") {
					event.currentTarget.blur();
				}
				if (event.key === "Escape") {
					onClose();
				}
			}}
			onPointerDown={(event) => event.stopPropagation()}
		/>
	);
}
