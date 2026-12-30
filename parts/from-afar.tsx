// What a card says in large while it is seen from afar.

import { type ReactNode, useRef } from "react";
import { useStill } from "../kurowire.ts";
import { useUnzoom } from "../stores/unzoom.ts";

/** A box whose letters are sized by how far away one is. They are laid out anew by it, so only once the view rests. */
export function FromAfar({
	className,
	children,
}: {
	readonly className: string | undefined;
	readonly children: ReactNode;
}) {
	const { camera } = useStill();
	const box = useRef<HTMLDivElement>(null);
	useUnzoom(camera.resting, box);
	return (
		<div className={className} ref={box}>
			{children}
		</div>
	);
}
