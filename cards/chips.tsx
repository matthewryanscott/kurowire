// The names of files in still text, drawn as Pi draws them in a conversation: a chip that opens it. What it opens Pi finds
// out, in the agent's own conversation: a press goes on to it (`onward.ts`).

import type { MarkdownInlineCodeProps } from "@earendil-works/elanor-markdown/react";
import { Chip, InlineCode } from "@earendil-works/elanor-react";
import { DescriptionIcon, FolderIcon } from "@earendil-works/pi-roam/v1/web";
import styles from "./still.module.css";

/** A line or a range of a file, after its name. */
const LINE = /(?::\d+(?:[:-]\d+)?|#L\d+(?:-L?\d+)?)$/u;
/** Code, an address, a package, another machine or another person's home. */
const NO_PATH = /[\s"'`<>()[\]{}*?|$;\\]|^@|^\/\/|^~[^/]|^[a-z][a-z0-9+.-]*:/iu;
/** The name of a file: with an ending, or with a dot before it. */
const FILE = /^(?:\.?[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.\p{L}[\p{L}\p{N}]{0,9}|\.[\p{L}\p{N}_-][\p{L}\p{N}_.-]*)$/u;
/** From the root or from home; or a folder's, which ends in a slash. */
const FULL = /^(?:~$|~\/|\/.)|[\p{L}\p{N}].*\/$/u;

/** Whether `code` names a file or a folder. Pi goes by the same, in `pathOf`, and keeps that to itself. */
export function isPath(code: string): boolean {
	const path = code.replace(LINE, "");
	return !NO_PATH.test(path) && (FULL.test(path) || FILE.test(path.slice(path.lastIndexOf("/") + 1)));
}

export function CodeOrFile({ code }: MarkdownInlineCodeProps) {
	if (!isPath(code)) {
		return <InlineCode>{code}</InlineCode>;
	}
	return (
		<button className={styles.chip} data-kurowire-onward="file" title={`Open ${code}`} type="button">
			<Chip.Root density="compact" variant="soft">
				<Chip.Icon>{code.endsWith("/") ? <FolderIcon /> : <DescriptionIcon />}</Chip.Icon>
				<Chip.Label data-kurowire-chip="">{code}</Chip.Label>
			</Chip.Root>
		</button>
	);
}
