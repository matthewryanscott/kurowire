// Where the caret is in a field one writes in, to put it back there: a field that gets the focus again has it at its start.

export interface Caret {
	readonly field: Element;
	readonly putBack: () => void;
}

/** Where the caret is in `field`, or the selection, to put it back there; `undefined`: not in it, or none to write in. */
export function caretOf(field: Element): Caret | undefined {
	// The grid holds every card's field: a selection in one of those is no caret of its own.
	if (!(field instanceof HTMLElement && field.isContentEditable)) {
		return undefined;
	}
	const found = selectionAt(field);
	if (found === undefined || !found.ends.every(({ node }) => field.contains(node))) {
		return undefined;
	}
	const { selection, ends } = found;
	const holds = ({ node, at }: End) =>
		field.contains(node) && at <= (node instanceof CharacterData ? node.length : node.childNodes.length);
	return {
		field,
		putBack: () => {
			const [from, to] = ends;
			if (holds(from) && holds(to)) {
				selection.setBaseAndExtent(from.node, from.at, to.node, to.at);
			}
		},
	};
}

/** One end of a selection: in which node, and how far in it. */
interface End {
	readonly node: Node;
	readonly at: number;
}
type Tree = (Document | ShadowRoot) & { readonly getSelection?: () => Selection | null };

/** What is selected in the tree `field` is in. Chromium asks that tree, the others the document, WebKit naming the tree. */
function selectionAt(
	field: Element,
): { readonly selection: Selection; readonly ends: readonly [End, End] } | undefined {
	const tree = field.getRootNode() as Tree;
	const asksTree = "getSelection" in tree;
	const selection = asksTree ? (tree.getSelection?.() ?? null) : document.getSelection();
	if (selection === null) {
		return undefined;
	}
	const range =
		!asksTree && tree instanceof ShadowRoot ? selection.getComposedRanges?.({ shadowRoots: [tree] })[0] : undefined;
	const [from, start, to, end] =
		range === undefined
			? [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset]
			: [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
	return from === null || to === null
		? undefined
		: {
				selection,
				ends: [
					{ node: from, at: start },
					{ node: to, at: end },
				],
			};
}
