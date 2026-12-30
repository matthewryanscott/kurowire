// Kurowire on the page: the grid's view, its commands, the library, a grid recommended in a project, and the grids as
// folders in the sidebar.
// What a former version kept is under its present name before anything reads it.
import "./kept.ts";

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import {
	Components,
	command,
	componentOf,
	LanIcon,
	MenuBookIcon,
	pageHold,
	Recommended,
	requestForm,
	thingPage,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarView } from "@earendil-works/pi-roam/v1/web/chrome";
import { CodingRailActions, CodingRailRows, CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { COMMANDS } from "./commands.ts";
import { GridKind, GridView, LibraryKind, LibraryView } from "./contract.ts";
import { PutOnAsked } from "./dialogs/put-on.tsx";
import { GRID_READ, GridScreen } from "./grid-view.tsx";
import { QuestionIcon } from "./icons.tsx";
import { LIBRARY_READ, LibraryScreen } from "./library-view.tsx";
import { LookHold } from "./look.ts";
import { messages } from "./messages.ts";
import { PhoneBar } from "./phone/bar.tsx";
import { PlaceRoute } from "./phone/place.ts";
import { kurowirePlugin } from "./plugin.ts";
import { AtEnd, RequestForm, RequestName } from "./questions/dock.tsx";
import { QuestionsRequest } from "./questions/kept.ts";
import { RAIL_ACTIONS, RAIL_ROWS, RAIL_SECTIONS } from "./sidebar.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, GridKind, {
		title: messages.message("gridTitle"),
		icon: LanIcon,
		views: [
			{
				id: GridView,
				title: messages.message("view"),
				area: "main",
				component: GridScreen,
				read: GRID_READ,
				route: PlaceRoute,
				// Drawn again it would load every conversation anew.
				keepMounted: true,
			},
		],
	});
	thingPage(self, LibraryKind, {
		title: messages.message("libraryTitle"),
		icon: MenuBookIcon,
		views: [
			{
				id: LibraryView,
				title: messages.message("libraryTitle"),
				area: "main",
				component: LibraryScreen,
				read: LIBRARY_READ,
			},
		],
	});
	requestForm(self, QuestionsRequest, RequestForm, { icon: QuestionIcon, description: RequestName, keepDraft: true });
	composerPart(self, { slot: "below", part: kurowirePlugin.id("questions"), component: AtEnd });
	for (const each of Object.values(COMMANDS)) {
		command(self, each);
	}
	pageHold(self, LookHold);
	pageHold(self, PutOnAsked);
	self.contribute(Components, [componentOf(TitleBarView, PhoneBar, { replaces: true })]);
	self.contribute(Recommended, [{ place: Project, kinds: [GridKind] }]);
	self.contribute(CodingRailRows, RAIL_ROWS);
	self.contribute(CodingRailSections, RAIL_SECTIONS);
	self.contribute(CodingRailActions, RAIL_ACTIONS);
	self.contribute(Translations, messages.translations);
});
