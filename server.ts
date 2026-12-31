// Kurowire on the server: its store, its engine, the library, the roles, the lock on global notes, who is on which grid, and the grid. Each method of the
// grid first settles who asks: a person with Edit, or an agent on the grid, which may do what a person does only while it
// is an operator.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts, serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { serveDefaultStore } from "./default-store.ts";
import { serveDeletedNotes } from "./deleted-notes.ts";
import { serveDismissed } from "./dismissed.ts";
import { serveEnds } from "./ends/serve.ts";
import { serveEndStore } from "./ends/store.ts";
import { serveEngine } from "./engine.ts";
import { serveFirstRoles } from "./first-roles.ts";
import { serveFormer } from "./former.ts";
import { serveGuests } from "./guests.ts";
import { LOOK_HEAD_SCRIPT } from "./look-head.ts";
import { serveOwnWords } from "./own-words.ts";
import { SeenHints } from "./phone/seen-hints.ts";
import { serveAsking } from "./questions/asking.ts";
import { QuestionsRequest } from "./questions/kept.ts";
import { serveAsked } from "./questions/store.ts";
import { serveRoleStore } from "./role-store.ts";
import { serveRuns } from "./runs/watching.ts";
import { serveEyes } from "./server/eyes.ts";
import { serveGrid } from "./server/grid.ts";
import { serveLibrary } from "./server/library.ts";
import { serveLock } from "./server/lock.ts";
import { serveRoles } from "./server/roles.ts";
import { serveSettling } from "./server/settling.ts";
import { serveWhereabouts } from "./server/whereabouts.ts";
import { serveStarts } from "./starts/serve.ts";
import { serveStore } from "./store.ts";

export default defineFacet((host, self) => {
	self.contribute(PageHeadScripts, { source: LOOK_HEAD_SCRIPT, when: "always" });
	self.contribute(Preferences, [SeenHints]);
	serveRequestTypes(self, [QuestionsRequest]);
	serveStore(host);
	serveAsked(host);
	serveAsking(host);
	serveDismissed(host);
	serveDeletedNotes(host);
	serveGuests(host);
	serveOwnWords(host);
	serveEndStore(host);
	serveEnds(host);
	serveEngine(host);
	serveRuns(host);
	serveFormer(host);
	serveLock(host);
	serveStarts(host);
	serveSettling(host);
	serveWhereabouts(host);
	serveRoleStore(host);
	serveDefaultStore(host);
	serveFirstRoles(host);
	serveLibrary(host);
	serveRoles(host);
	serveEyes(host);
	serveGrid(host);
});
