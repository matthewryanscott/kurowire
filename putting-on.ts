// The session a person is putting on a grid, from its row in Pi's sidebar. Its dialog is drawn beside the page
// (`dialogs/put-on.tsx`): the row, and on a phone the whole sidebar, go away while it is open.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { Signal } from "./stores/signal.ts";

class PuttingOn extends Signal {
	session: SessionId | undefined;

	ask(session: SessionId | undefined): void {
		this.session = session;
		this.tell();
	}
}

export const puttingOn = new PuttingOn();
