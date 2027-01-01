import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LanIcon, type RouteShape, type ThingViewProps, thingPage } from "@earendil-works/pi-roam/v1/web";
import { fixture, messages, View } from "./contract.ts";

const resultRoute: RouteShape<string | undefined> = {
	parse: ([value]) => ({ value, inner: [] }),
	format: (value) => (value === undefined ? [] : [value]),
};
const read = ["result"] as const;
function Results({ route, held }: ThingViewProps<typeof View, typeof read, string | undefined>) {
	return <div data-test-result={route.value ?? "full"}>{held.data.result}</div>;
}
export default defineFacet((_host, self) => {
	const title = messages.message("view");
	self.contribute(Translations, messages.translations);
	thingPage(self, View, {
		title,
		icon: LanIcon,
		views: [
			{
				id: fixture.view("results"),
				title,
				area: "main",
				component: Results,
				read,
				route: resultRoute,
			},
		],
	});
});
