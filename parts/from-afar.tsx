// What a card says while it is seen from afar on a desk, in letters as large on the screen from anywhere.

import { type CSSProperties, type ReactNode, useRef } from "react";
import { useStill } from "../kurowire.ts";
import { useSize } from "../stores/boxes.ts";
import { measures } from "../stores/measures.ts";
import { useUnzoom } from "../stores/unzoom.ts";
import styles from "./from-afar.module.css";

/** On card `id`: its letters go by how wide that is on the screen. They are laid out anew by it, so only once the view rests. */
export function FromAfar({
	id,
	className = "",
	children,
	...more
}: {
	readonly id: string;
	readonly className?: string | undefined;
	/** How much of it has room, for its stylesheet: what is on it, and whether its name goes on in more than one line. */
	readonly "data-has"?: string | undefined;
	readonly "data-lines"?: string | undefined;
	readonly children: ReactNode;
}) {
	const { boxes, camera } = useStill();
	const size = useSize(boxes, id);
	const box = useRef<HTMLDivElement>(null);
	useUnzoom(camera.resting, box);
	const sizes = { "--w": size?.w ?? 0, "--l": measures().letters } as CSSProperties;
	return (
		<div className={`${styles.sizes} ${className}`} ref={box} style={sizes} {...more}>
			{children}
		</div>
	);
}
