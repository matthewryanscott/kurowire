// The tints of notes and groups, as a row of dots in their menu. The name of the one that is pointed at stands beside them.

import { useKurowire } from "./kurowire.ts";
import type { Parts } from "./menus.tsx";
import { usePhone } from "./phone/form.ts";
import { TINTS, type Tint } from "./shapes.ts";
import styles from "./tints.module.css";
import { capital } from "./words.ts";

interface Tintable {
	readonly id: string;
	readonly tint?: Tint;
}

/** `of`: all that a press tints. */
export function TintItems({ of, menu: M }: { readonly of: readonly Tintable[]; readonly menu: Parts }) {
	const { acts } = useKurowire();
	const isPhone = usePhone();
	const [first] = of;
	const same = of.every(({ tint }) => tint === first?.tint);
	const ids = of.map(({ id }) => id);
	return (
		<M.Group className={styles.tints}>
			<M.GroupLabel>Tint</M.GroupLabel>
			{[undefined, ...TINTS].map((tint) => {
				const name = tint === undefined ? "None" : capital(tint);
				const on = same && first?.tint === tint;
				return (
					<M.Item
						aria-label={`Tint: ${name}${on ? ", as now" : ""}`}
						className={styles.item}
						data-kurowire-tint={tint ?? "none"}
						data-on={on ? "" : undefined}
						data-tint={tint}
						key={name}
						onClick={() => on || acts.tint(ids, tint)}
					>
						<span className={styles.dot} />
						{isPhone ? null : <span className={styles.name}>{name}</span>}
					</M.Item>
				);
			})}
		</M.Group>
	);
}
