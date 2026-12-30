// What every dialog is made of: its frame, its form with the way out, its calls to the grid, and the switches in it.

import { Button, Modal, SegmentedControl, Switch } from "@earendil-works/elanor-react";
import { ErrorLine } from "@earendil-works/pi-roam/v1/web";
import {
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { type Edit, useKurowire } from "../kurowire.ts";
import { problemOf, worded } from "../words.ts";
import styles from "./dialogs.module.css";

export type Context = Parameters<Edit["link"]>[1];

/** What a dialog's calls did: whether one is out, and why the last was refused. */
export function useCalls(onDone?: () => void) {
	const { acts } = useKurowire();
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	/** Does `call`, and closes the dialog unless it is to `stay`. Whether it was done. */
	const run = async (
		call: (edit: Edit, context: Context) => Promise<unknown>,
		{ stay = false, say }: { readonly stay?: boolean; readonly say?: string } = {},
	): Promise<boolean> => {
		if (pending) {
			return false;
		}
		setPending(true);
		setError(undefined);
		let refusal: string | undefined;
		const done = await acts.run(async (edit, context) => {
			try {
				await call(edit, context);
			} catch (error_) {
				refusal = problemOf(error_);
				throw error_;
			}
		}, say);
		setPending(false);
		if (!done) {
			setError(worded(refusal));
		} else if (!stay) {
			onDone?.();
		}
		return done;
	};
	return { pending, error, run };
}

/** What is behind a dialog; not the ends of one, by which Tab goes round in it. */
const BEHIND = '[aria-hidden="true"]:not([data-base-ui-focus-guard])';

/** A field one writes in; a switch has a hidden one of its own. */
const FIELD = 'input:not([aria-hidden="true"]), textarea';

/**
 * Keeps the focus in a dialog. What it was opened from, a menu or another dialog, gives the focus back as it closes, a
 * moment after this one is there: to what is behind it by then. One that is behind itself leaves that to the one before it:
 * two would take it from each other for good.
 */
function useFocusIn(): RefObject<HTMLDivElement | null> {
	const popup = useRef<HTMLDivElement>(null);
	useEffect(() => {
		let last: HTMLElement | undefined;
		const comeIn = () => {
			(last ?? popup.current?.querySelector<HTMLElement>(FIELD) ?? popup.current)?.focus();
		};
		const onFocus = ({ target }: FocusEvent) => {
			if (!(target instanceof HTMLElement)) {
				return;
			}
			if (popup.current?.contains(target)) {
				last = target;
			} else if (target.closest(BEHIND) !== null && popup.current?.closest(BEHIND) === null) {
				comeIn();
			}
		};
		document.addEventListener("focusin", onFocus);
		// By the second frame a dialog has the focus where it wants it, unless that was taken before anyone listened here.
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => {
				if (popup.current?.contains(document.activeElement) === false) {
					comeIn();
				}
			});
		});
		return () => {
			cancelAnimationFrame(frame);
			document.removeEventListener("focusin", onFocus);
		};
	}, []);
	return popup;
}

export function Frame({
	title,
	wide = false,
	className = "",
	onClose,
	children,
	name,
	back,
	bare = false,
}: {
	readonly title: string;
	readonly wide?: boolean;
	/** What makes it another size. */
	readonly className?: string | undefined;
	readonly onClose: () => void;
	readonly children: ReactNode;
	readonly name: string;
	/** What has the focus again once it is closed. */
	readonly back?: (() => HTMLElement | undefined) | undefined;
	/** Whether what is in it is Pi's, and looks as it does there. */
	readonly bare?: boolean;
}) {
	const popup = useFocusIn();
	const onOpenChange = (open: boolean, { event, reason }: { readonly event: Event; readonly reason: string }) => {
		// A terminal in it takes Escape for its program.
		const isTaken = reason === "escape-key" && event.defaultPrevented;
		if (!(open || isTaken)) {
			onClose();
		}
	};
	return (
		<Modal.Root onOpenChange={onOpenChange} open={true}>
			<Modal.Portal>
				{/* Over another dialog too: else the two look like one. */}
				<Modal.Backdrop forceRender={true} />
				<Modal.Viewport>
					<Modal.Popup
						className={`${wide ? styles.wide : styles.dialog} ${className}`}
						data-kurowire-dialog={name}
						data-kurowire-look=""
						{...(back === undefined ? {} : { finalFocus: back })}
						ref={popup}
					>
						<Modal.Title>{title}</Modal.Title>
						<Modal.Body className={bare ? undefined : styles.dialogBody}>{children}</Modal.Body>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

/** What a dialog asks for, sent once it is `ready`, by its button or by Enter. */
export function Form({
	ready,
	onSend,
	children,
}: {
	readonly ready: boolean;
	readonly onSend: () => void;
	readonly children: ReactNode;
}) {
	return (
		<form
			className={styles.form}
			onSubmit={(event) => {
				event.preventDefault();
				if (ready) {
					onSend();
				}
			}}
		>
			{children}
		</form>
	);
}

/** Sends the form a field is in, where Enter alone begins a new line. */
export function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>): void {
	if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
		event.currentTarget.form?.requestSubmit();
	}
}

/** Why the last call was refused. */
export const Refusal = ({ error }: { readonly error: string | undefined }) => (
	<ErrorLine {...(error === undefined ? {} : { text: error })} />
);

/**
 * Keeps the foot of a dialog where it was as it opened: what is read or happens meanwhile makes the dialog grow upwards,
 * and what one is about to press stays under the pointer.
 */
function useHeld(holds: boolean): RefObject<HTMLDivElement | null> {
	const foot = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const dialog = foot.current?.closest<HTMLElement>("[data-kurowire-dialog]");
		if (holds && dialog) {
			dialog.style.setProperty("--opened", `${dialog.offsetHeight}px`);
			dialog.dataset.kurowireHolds = "";
		}
	}, [holds]);
	return foot;
}

/** The foot of a dialog, in view however far one scrolls: what was refused, the way out, and what it does. */
export function Actions({
	onClose,
	children,
	error,
	holds = false,
}: {
	readonly onClose: () => void;
	readonly children?: ReactNode;
	readonly error?: string | undefined;
	/** Whether it stays where it is though what stands above it changes by itself. */
	readonly holds?: boolean;
}) {
	return (
		<div className={styles.foot} ref={useHeld(holds)}>
			<Refusal error={error} />
			<Modal.Actions>
				<Button hierarchy="tertiary" onClick={onClose}>
					Cancel
				</Button>
				{children}
			</Modal.Actions>
		</div>
	);
}

/** The button a dialog is there for: it sends its form, or does `onClick`. */
export function Submit({
	children,
	icon,
	onClick,
	...more
}: {
	readonly children: ReactNode;
	readonly icon?: ReactNode;
	readonly disabled?: boolean;
	readonly pending?: boolean;
	readonly semantic?: "negative";
	readonly onClick?: (event: MouseEvent) => void;
}) {
	return (
		<Button
			data-kurowire-submit=""
			hierarchy="primary"
			iconStart={icon}
			{...more}
			{...(onClick === undefined ? { type: "submit" } : { onClick })}
		>
			{children}
		</Button>
	);
}

export function Toggle({
	label,
	hint,
	checked,
	disabled = false,
	onChange,
	name,
}: {
	readonly label: string;
	readonly hint?: string;
	readonly checked: boolean;
	readonly disabled?: boolean;
	readonly onChange: (checked: boolean) => void;
	readonly name?: string;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control.
		<label className={styles.toggle} data-kurowire-toggle={name}>
			<span>
				{label}
				{hint === undefined ? null : <small>{hint}</small>}
			</span>
			<Switch.Root checked={checked} disabled={disabled} onCheckedChange={onChange}>
				<Switch.Thumb />
			</Switch.Root>
		</label>
	);
}

/** One of a few, side by side. `handle`: what finds them, as `data-kurowire-…`. */
export function Choice<T extends string>({
	label,
	of,
	value,
	onPick,
	handle = "choice",
}: {
	readonly label: string;
	readonly of: readonly (readonly [value: T, words: string])[];
	readonly value: T;
	readonly onPick: (value: T) => void;
	readonly handle?: string;
}) {
	return (
		<SegmentedControl.Root
			aria-label={label}
			onValueChange={([next]) => {
				const picked = of.find(([each]) => each === next);
				if (picked !== undefined) {
					onPick(picked[0]);
				}
			}}
			value={[value]}
		>
			{of.map(([each, words]) => (
				<SegmentedControl.Item key={each} value={each} {...{ [`data-kurowire-${handle}`]: each }}>
					{words}
				</SegmentedControl.Item>
			))}
		</SegmentedControl.Root>
	);
}
