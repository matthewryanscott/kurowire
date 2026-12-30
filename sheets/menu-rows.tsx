// The items of a menu as rows of a sheet: what one can do with a note, a group or a cell is said once (`menus.tsx`), for a
// menu and for this.

import type { ReactNode } from "react";
import type { ItemProps, Parts } from "../menus.tsx";
import { useCloseSheet } from "./frame.tsx";
import styles from "./menu-rows.module.css";

function Item({ icon, children, className = "", onClick, ...more }: ItemProps) {
	const close = useCloseSheet();
	return (
		<button
			className={`${styles.item} ${className}`}
			onClick={() => {
				close();
				onClick?.();
			}}
			role="menuitem"
			type="button"
			{...more}
		>
			{icon}
			<span className={styles.words}>{children}</span>
		</button>
	);
}

const Group = ({
	className = "",
	children,
}: {
	readonly className?: string | undefined;
	readonly children?: ReactNode;
}) => <fieldset className={`${styles.group} ${className}`}>{children}</fieldset>;

export const MENU_ROWS: Parts = {
	Item,
	Separator: () => null,
	Group,
	GroupLabel: ({ children }) => <legend className={styles.label}>{children}</legend>,
};
