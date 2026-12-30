// Tells that something happened, and nothing else.

import { Signal } from "./signal.ts";

export class Bell extends Signal {
	readonly ring = (): void => this.tell();
}
