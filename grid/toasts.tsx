// What the grid says for a moment, with a button to take it back or to go there.

import { type MouseEvent, useSyncExternalStore } from "react";
import type { Toast, ToastStore } from "../stores/toasts.ts";
import type { Step, UndoStack } from "../stores/undo.ts";
import styles from "./grid.module.css";

/** A press on it leaves the caret where it is: the button is gone a moment later, and what one types would be lost. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

export function Toasts({
	store,
	history,
	onUndo,
	isOne = false,
}: {
	readonly store: ToastStore;
	readonly history: UndoStack;
	readonly onUndo: (step: Step) => void;
	/** Where there is room for one: the last of them shows, and the one before it once that is over. */
	readonly isOne?: boolean;
}) {
	const all = useSyncExternalStore(store.subscribe, () => store.toasts);
	const last = all.reduce<Toast | undefined>(
		(one, toast) => (toast.gone === true || (one !== undefined && one.id > toast.id) ? one : toast),
		undefined,
	);
	const toasts = isOne ? all.filter((toast) => toast === last) : all;
	return (
		<div aria-live="polite" className={styles.toasts}>
			{toasts.map((toast) => (
				<Message history={history} key={toast.id} onUndo={onUndo} store={store} toast={toast} />
			))}
		</div>
	);
}

function Message({
	toast: { id, text, step, undo, act = "Undo", bad = false, gone = false },
	store,
	history,
	onUndo,
}: {
	readonly toast: Toast;
	readonly store: ToastStore;
	readonly history: UndoStack;
	readonly onUndo: (step: Step) => void;
}) {
	// Once something else was done to the same cards it can't be taken back by itself: its button goes, its room stays.
	const can = useSyncExternalStore(history.subscribe, () => step === undefined || history.canUndo(step));
	const press = () => {
		store.close(id);
		if (step === undefined) {
			undo?.();
		} else {
			onUndo(step);
		}
	};
	return (
		<div
			aria-hidden={gone}
			className={styles.toast}
			data-bad={bad ? "" : undefined}
			data-gone={gone ? "" : undefined}
			data-kurowire-toast={gone ? undefined : ""}
			onPointerEnter={() => store.hold(id)}
			onPointerLeave={() => store.hold(undefined)}
		>
			<span>{text}</span>
			{step === undefined && undo === undefined ? null : (
				<button
					data-can={can ? "" : undefined}
					disabled={gone || !can}
					onClick={press}
					onMouseDown={keepFocus}
					type="button"
				>
					{act}
				</button>
			)}
			<button
				aria-label="Dismiss"
				disabled={gone}
				onClick={() => store.close(id)}
				onMouseDown={keepFocus}
				type="button"
			>
				×
			</button>
		</div>
	);
}
