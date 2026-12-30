import "./base.css";
import "./app.tsx";

// To the page around it, if there is one (`framed.html`).
if (parent !== window) {
	parent.postMessage("the trial is here", "*");
}
