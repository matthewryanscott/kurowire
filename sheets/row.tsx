// One row of a sheet: what it is, in words, and what stands at its end. Most sheets are made of them.

import { ChevronRightIcon, RowList } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { flag } from "../parts/flag.ts";
import styles from "./row.module.css";

/** What finds it. */
type Handles = Readonly<Record<`data-kurowire-${string}`, string | undefined>>;

export function Row({
	icon,
	name,
	line,
	end,
	leads = false,
	ends = false,
	isHere = false,
	isOn,
	disabled = false,
	handle,
	onPress,
}: {
	readonly icon?: ReactNode;
	readonly name: ReactNode;
	readonly line?: ReactNode;
	/** What stands at its end. */
	readonly end?: ReactNode;
	/** Whether it leads on to more: a sign at its end says so. */
	readonly leads?: boolean;
	/** Whether it ends something. */
	readonly ends?: boolean;
	/** Whether it is where one is. */
	readonly isHere?: boolean;
	/** Whether it is picked, where a press picks it or lets it go. */
	readonly isOn?: boolean;
	readonly disabled?: boolean;
	readonly handle?: Handles;
	readonly onPress: () => void;
}) {
	return (
		<button
			aria-current={isHere ? "true" : undefined}
			aria-pressed={isOn}
			className={styles.row}
			data-ends={flag(ends)}
			disabled={disabled}
			onClick={onPress}
			type="button"
			{...handle}
		>
			{icon}
			<Words line={line} name={name} />
			{end === undefined && !leads ? null : (
				<span className={styles.end}>
					{end}
					{leads ? <ChevronRightIcon /> : null}
				</span>
			)}
		</button>
	);
}

const Words = ({ name, line }: { readonly name: ReactNode; readonly line?: ReactNode }) => (
	<span className={styles.words}>
		<strong className={styles.name}>{name}</strong>
		{line === undefined ? null : <small className={styles.line}>{line}</small>}
	</span>
);

export const Rows = ({ children }: { readonly children: ReactNode }) => <div className={styles.rows}>{children}</div>;

/** A row with one thing more to press at its end, such as a switch. */
export const Beside = ({ children, end }: { readonly children: ReactNode; readonly end: ReactNode }) => (
	<div className={styles.beside}>
		{children}
		{end}
	</div>
);

/** What stands over some of them, and how many they are. */
export const Heading = ({ children, count }: { readonly children: ReactNode; readonly count?: number }) => (
	<h3 className={styles.heading}>
		{children}
		{count === undefined ? null : <small className={styles.count}>{count}</small>}
	</h3>
);

/**
 * Rows Pi draws, such as those of its model picker. `says`: what stands in the place of theirs where they have nothing to
 * say; the press is Pi's all the same.
 */
export const PiRows = ({
	says,
	children,
}: {
	readonly says: { readonly name: string; readonly line: string } | undefined;
	readonly children: ReactNode;
}) => (
	<div className={styles.ofPi} data-covered={flag(says !== undefined)}>
		{says === undefined ? null : (
			<div aria-hidden="true" className={styles.row}>
				<Words {...says} />
				<span className={styles.end}>
					<ChevronRightIcon />
				</span>
			</div>
		)}
		<RowList>{children}</RowList>
	</div>
);
