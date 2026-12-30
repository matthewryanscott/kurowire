// How this person sees the grids on this device.

import { type CSSProperties, useSyncExternalStore } from "react";
import { useAllCollapsed } from "../collapsed.ts";
import dialogs from "../dialogs/dialogs.module.css";
import { Choice, Toggle } from "../dialogs/frame.tsx";
import { Kuro } from "../kuro.tsx";
import { useKurowire } from "../kurowire.ts";
import { setAll, setLight, setTheme, useLook, wornBy } from "../look.ts";
import { Keys } from "../menus.tsx";
import { usePhone } from "../phone/form.ts";
import { THEMES } from "../themes/list.ts";
import type { Theme } from "../themes/theme.ts";
import styles from "./look.module.css";

export function LookSection() {
	const { acts } = useKurowire();
	const collapsed = useAllCollapsed();
	const isPhone = usePhone();
	return (
		<div>
			<Themes />
			{/* What a card shows on a phone goes by its width. */}
			{isPhone ? null : (
				<section className={dialogs.settings}>
					<Toggle
						checked={collapsed}
						hint="Cards say how their agents do, without the conversation. Each still opens by itself."
						label="Collapse every agent"
						name="collapsed"
						onChange={acts.collapseAll}
					/>
				</section>
			)}
		</div>
	);
}

function Themes() {
	const { theme, isAll, light } = useLook();
	return (
		<section className={dialogs.settings}>
			<h3>
				Theme <Keys of="lastTheme" />
			</h3>
			<div aria-label="Theme" className={styles.themes} role="radiogroup">
				<Tile hint="Light or dark, as Pi is." isOn={theme === undefined} name="Pi's own" theme={undefined} />
				{THEMES.map((each) => (
					<Tile hint={each.hint} isOn={each === theme} key={each.id} name={each.name} theme={each} />
				))}
			</div>
			{theme === undefined ? null : (
				<div className={styles.ways}>
					<Choice
						handle="theme-where"
						label="Where the theme goes"
						of={[
							["all", "All of Pi"],
							["grid", "Only the grid"],
						]}
						onPick={(where) => setAll(where === "all")}
						value={isAll ? "all" : "grid"}
					/>
					{theme.day === undefined ? null : (
						<Choice
							handle="theme-light"
							label="Whether the theme is light or dark"
							of={[
								["pi", "As Pi is"],
								["light", "Light"],
								["dark", "Dark"],
							]}
							onPick={setLight}
							value={light}
						/>
					)}
				</div>
			)}
		</section>
	);
}

/** One of them: the arrows go from one to the next, as they do between a page's radio buttons. */
function Tile({
	theme,
	name,
	hint,
	isOn,
}: {
	/** `undefined`: Pi's own look. */
	readonly theme: Theme | undefined;
	readonly name: string;
	readonly hint: string;
	readonly isOn: boolean;
}) {
	return (
		<label className={styles.tile} data-kurowire-theme-choice={theme?.id ?? "pi"} title={hint}>
			<input
				aria-label={`${name}. ${hint}`}
				checked={isOn}
				name="kurowire-theme"
				onChange={() => setTheme(theme)}
				type="radio"
			/>
			<Piece theme={theme} />
			<strong>{name}</strong>
		</label>
	);
}

const device = matchMedia("(prefers-color-scheme: dark)");
const onDevice = (changed: () => void) => {
	device.addEventListener("change", changed);
	return () => device.removeEventListener("change", changed);
};

/** A piece of grid in a theme: an operator at work with an agent, whatever the page around it wears. */
export function Piece({ theme }: { readonly theme: Theme | undefined }) {
	// Pi's own look changes with the device's.
	useSyncExternalStore(onDevice, () => device.matches);
	return (
		<span aria-hidden="true" className={styles.piece} style={wornBy(theme) as CSSProperties}>
			<svg aria-hidden="true" viewBox="0 0 200 116">
				<path d="M80 47 C 106 47 94 75 120 75" />
				<path d="M80 47 C 106 47 94 75 120 75" />
			</svg>
			<Card mood="works" isOperator={true} />
			<Card mood="awake" isOperator={false} />
		</span>
	);
}

const Card = ({ mood, isOperator }: { readonly mood: "works" | "awake"; readonly isOperator: boolean }) => (
	<span className={styles.card} data-operator={isOperator ? "" : undefined}>
		<Kuro mood={mood} />
		<b />
		<i />
		<i />
	</span>
);
