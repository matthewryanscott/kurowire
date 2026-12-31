// What a text begins with, as it is set, on a card that is seen from afar: its own blocks one below the other, down to where the
// card ends. What goes on there fades out into it.

import { type CSSProperties, memo } from "react";
import { flag } from "../parts/flag.ts";
import styles from "./beginning.module.css";
import type { Block } from "./blocks.ts";
import { gapAbove } from "./setting.ts";

/** `isQuiet`: no more than a few lines below something else, none of them brighter than the others. */
export const Beginning = memo(function BeginningView({
	blocks,
	isQuiet = false,
}: {
	readonly blocks: readonly Block[];
	readonly isQuiet?: boolean;
}) {
	return (
		<div className={styles.beginning} data-kurowire-beginning="" data-quiet={flag(isQuiet)}>
			<div>
				{blocks.map(({ kind, number, depth, pieces }, n) => (
					<p
						data-kind={kind}
						data-number={number === undefined ? undefined : `${number}.`}
						// biome-ignore lint/suspicious/noArrayIndexKey: they are the blocks of one text, in their order.
						key={n}
						style={{ "--gap": gapAbove(kind, blocks[n - 1]?.kind), "--deep": depth } as CSSProperties}
					>
						{pieces.map(({ words, how }, at) => {
							if (how === "plain") {
								return words;
							}
							const Voice = how === "strong" ? "b" : "em";
							// biome-ignore lint/suspicious/noArrayIndexKey: the same.
							return <Voice key={at}>{words}</Voice>;
						})}
					</p>
				))}
			</div>
		</div>
	);
});
