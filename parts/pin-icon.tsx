// What kind of thing lies on a card, as a sign: a note's own, else the one Pi has for that kind.

import { DescriptionIcon, useKindIcon } from "@earendil-works/pi-roam/v1/web";
import { createElement } from "react";
import type { Pin } from "../shapes.ts";

export function PinIcon({ kind }: { readonly kind: Pin["kind"] }) {
	const iconOf = useKindIcon();
	return kind === "pi.markdown-documents.document" ? <DescriptionIcon /> : createElement(iconOf(kind));
}
